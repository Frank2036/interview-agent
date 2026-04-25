import { NextRequest } from 'next/server';
import { ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';
import {
  getScoreDescription,
} from './score-prompt';
import {
  generateSummaryStream,
  generateScoreTableStream,
  saveScoreResult,
} from './generate-steps';

// 结构化日志辅助：所有日志自动带 recordId 前缀，便于生产环境按记录追踪
function createLogger(recordId: string) {
  const prefix = `[Generate:${recordId.substring(0, 8)}]`;
  return {
    info: (msg: string, ...args: unknown[]) => console.info(`${prefix} ${msg}`, ...args),
    warn: (msg: string, ...args: unknown[]) => console.warn(`${prefix} ${msg}`, ...args),
    error: (msg: string, ...args: unknown[]) => console.error(`${prefix} ${msg}`, ...args),
  };
}

// SSE 流式生成可能耗时较长
export const maxDuration = 300;

const execFileAsync = promisify(execFile);

/**
 * 将 WebM 等不支持的音频格式转换为 MP3
 */
async function convertToSupportedAudio(inputBuffer: Buffer, inputFormat: string, log: ReturnType<typeof createLogger>): Promise<{ buffer: Buffer; format: string }> {
  const supportedFormats = ['wav', 'mp3', 'ogg', 'm4a', 'mpeg'];
  const normalizedFormat = inputFormat.toLowerCase().replace(/^audio\//, '');

  if (supportedFormats.some(f => normalizedFormat.includes(f))) {
    return { buffer: inputBuffer, format: normalizedFormat.includes('mp3') || normalizedFormat.includes('mpeg') ? 'mp3' : normalizedFormat };
  }

  const tmpDir = '/tmp';
  const tmpId = `asr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = join(tmpDir, `${tmpId}_input.webm`);
  const outputPath = join(tmpDir, `${tmpId}_output.mp3`);

  try {
    await writeFile(inputPath, inputBuffer);
    await execFileAsync('ffmpeg', ['-i', inputPath, '-vn', '-ar', '16000', '-ac', '1', '-b:a', '128k', '-y', outputPath], {
      timeout: 120000,
    });
    const outputBuffer = await readFile(outputPath);
    log.info(`音频转换完成: ${normalizedFormat} → mp3, 大小=${inputBuffer.length}→${outputBuffer.length}`);
    return { buffer: outputBuffer, format: 'mp3' };
  } catch (convError) {
    log.error(`音频格式转换失败:`, convError instanceof Error ? convError.message : convError);
    return { buffer: inputBuffer, format: normalizedFormat };
  } finally {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
  }
}

// SSE helper
function sseData(data: object): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

/**
 * 生成访谈纪要 - SSE流式输出
 *
 * 整体流程：录音 → ASR转写 → LLM生成纪要 → LLM从纪要生成打分表
 *
 * SSE事件流：
 * 1. asr_status - ASR转写进度
 * 2. summary_chunk - 纪要内容（流式）
 * 3. score_chunk - 打分表内容（流式）
 * 4. complete - 完成（包含完整内容）
 */
export async function POST(request: NextRequest) {
  try {
    const { recordId } = await request.json();
    const log = createLogger(recordId || 'unknown');

    if (!recordId || typeof recordId !== 'string') {
      return new Response(sseData({ type: 'error', error: '缺少recordId参数' }), {
        status: 400,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_REGEX.test(recordId)) {
      return new Response(sseData({ type: 'error', error: '非法的记录ID' }), {
        status: 400,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    const client = getSupabaseClient();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();

    // 获取访谈记录
    const { data: record, error: recordError } = await client
      .from('interview_records')
      .select('*')
      .eq('id', recordId)
      .maybeSingle();

    if (recordError) throw new Error(`查询访谈记录失败: ${recordError.message}`);
    if (!record) {
      return new Response(sseData({ type: 'error', error: '访谈记录不存在' }), {
        status: 404,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    // 获取所有问题
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('*')
      .order('category_order', { ascending: true })
      .order('question_order', { ascending: true });

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);

    // 获取录音列表
    const { data: audios, error: audiosError } = await client
      .from('interview_audios')
      .select('*')
      .eq('record_id', recordId);

    if (audiosError) throw new Error(`查询录音失败: ${audiosError.message}`);

    const answers = record.answers || {};

    // === Step 1: ASR 转写录音 ===
    let audioTranscription = '';
    const audioEntries: Array<{ storagePath: string; label: string; format: string }> = [];

    if (record.audio_zip_path) {
      audioEntries.push({ storagePath: record.audio_zip_path, label: '完整访谈录音', format: record.audio_zip_path.split('.').pop() || 'webm' });
    }
    if (audios && audios.length > 0) {
      for (const audio of audios as Array<{ storage_path: string; question_id: string }>) {
        const matchedQuestion = questions.find((q: { id: string }) => q.id === audio.question_id);
        const label = matchedQuestion ? `问题${matchedQuestion.question_order}.${matchedQuestion.title}` : '录音';
        const format = audio.storage_path.split('.').pop() || 'webm';
        audioEntries.push({ storagePath: audio.storage_path, label, format });
      }
    }
    log.info(`共收集${audioEntries.length}条待转写录音`);

    if (audioEntries.length > 0) {
      const asrClient = new ASRClient(config, customHeaders);
      const transcriptionParts: string[] = [];

      for (const entry of audioEntries) {
        try {
          const { data: fileData, error: downloadError } = await client.storage
            .from('interview-audios')
            .download(entry.storagePath);

          if (downloadError || !fileData) {
            log.error(`下载录音失败 [${entry.label}]:`, downloadError?.message);
            continue;
          }

          const arrayBuffer = await (fileData as Blob).arrayBuffer();
          let audioBuffer: Buffer = Buffer.from(arrayBuffer);
          log.info(`下载完成: ${entry.label}, 大小=${audioBuffer.length}字节`);

          const converted = await convertToSupportedAudio(audioBuffer, entry.format, log);
          audioBuffer = converted.buffer;

          const base64Data = audioBuffer.toString('base64');
          log.info(`开始转写: ${entry.label}, base64长度=${base64Data.length}`);

          const result = await asrClient.recognize({ uid: recordId, base64Data });

          log.info(`转写完成: ${entry.label}, text长度=${result.text?.length || 0}`);
          if (result.text?.trim()) {
            transcriptionParts.push(`【${entry.label}】\n${result.text.trim()}`);
          }
        } catch (asrError) {
          log.error(`转写失败 [${entry.label}]:`, asrError instanceof Error ? asrError.message : asrError);
        }
      }

      if (transcriptionParts.length > 0) {
        audioTranscription = transcriptionParts.join('\n\n');
        log.info(`ASR转写总长度=${audioTranscription.length}`);
      }
    }

    // 构建手动回答摘要
    const categories: Record<string, Array<{ q: typeof questions[0]; answer: Record<string, unknown> }>> = {};
    questions.forEach((q: { category: string; id: string }) => {
      if (!categories[q.category]) categories[q.category] = [];
      categories[q.category].push({ q, answer: (answers[q.id] || {}) as Record<string, unknown> });
    });

    let manualAnswersSummary = '';
    let hasManualContent = false;
    Object.entries(categories).forEach(([category, items]) => {
      let categoryHasContent = false;
      let categoryText = `\n### ${category}\n`;
      items.forEach(({ q, answer }) => {
        const knowledgeExp = (answer.knowledgeExperience || answer.answerText || answer.description || '') as string;
        const rating = (answer.rating || answer.score || 0) as number;
        if (knowledgeExp || rating > 0) {
          hasManualContent = true;
          categoryHasContent = true;
          categoryText += `\n**${q.question_order}. ${q.title}**\n`;
          if (rating > 0) categoryText += `- 评分: ${rating}分 - ${getScoreDescription(rating)}\n`;
          if (knowledgeExp) categoryText += `- 描述: ${knowledgeExp}\n`;
        }
      });
      if (categoryHasContent) manualAnswersSummary += categoryText;
    });

    // 构建问题清单
    let questionsList = '';
    const catGroups: Record<string, typeof questions> = {};
    questions.forEach((q: { category: string }) => {
      const cat = q.category || '未分类';
      if (!catGroups[cat]) catGroups[cat] = [];
      catGroups[cat].push(q);
    });
    Object.entries(catGroups).forEach(([category, qs]) => {
      questionsList += `${category}：`;
      questionsList += qs.map((q: { question_order: number; title: string }) => `${q.question_order}. ${q.title}`).join('、');
      questionsList += '\n';
    });

    // === SSE 流式输出 ===
    const encoder = new TextEncoder();
    let generatedSummary = '';
    let generatedScoreTable = '';
    let controllerClosed = false;

    const stream = new ReadableStream({
      async start(controller) {
        const safeEnqueue = (data: Uint8Array) => {
          if (!controllerClosed) {
            try { controller.enqueue(data); } catch { controllerClosed = true; }
          }
        };
        const safeClose = () => {
          if (!controllerClosed) {
            try { controller.close(); } catch { /* already closed */ }
            controllerClosed = true;
          }
        };

        try {
          // === Step 2: 流式生成纪要 ===
          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成访谈纪要...' })));

          for await (const chunk of generateSummaryStream(
            record, questionsList, audioTranscription, hasManualContent, manualAnswersSummary, config, customHeaders,
          )) {
            generatedSummary += chunk;
            safeEnqueue(encoder.encode(sseData({ type: 'summary_chunk', content: chunk })));
            if (controllerClosed) break;
          }

          if (controllerClosed) { safeClose(); return; }
          log.info(`纪要生成完成, 长度=${generatedSummary.length}`);

          // === Step 3: 流式生成打分表 ===
          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成能力打分表...' })));

          const additionalInfo = (record.additional_info || '').trim();

          for await (const chunk of generateScoreTableStream(
            record, questions, generatedSummary, additionalInfo, hasManualContent, manualAnswersSummary, config, customHeaders,
          )) {
            generatedScoreTable += chunk;
            safeEnqueue(encoder.encode(sseData({ type: 'score_chunk', content: chunk })));
            if (controllerClosed) break;
          }

          if (controllerClosed) { safeClose(); return; }
          log.info(`打分表生成完成, 长度=${generatedScoreTable.length}`);

          // 兜底
          if (!generatedScoreTable) {
            generatedScoreTable = `# 员工能力评估打分表\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n> 打分表生成失败，请参考访谈纪要手动评分。`;
          }
          if (!generatedSummary) {
            generatedSummary = `# 员工访谈纪要\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n${manualAnswersSummary}${audioTranscription ? `\n---\n## 录音转写内容\n\n${audioTranscription}\n` : ''}`;
          }

          // === Step 4+5: 解析评分 + 覆盖手动评分 + 保存 ===
          const { finalScoreTable } = await saveScoreResult(
            recordId, generatedScoreTable, generatedSummary, questions, record.answers || {}, log,
          );

          clearCache(CACHE_KEYS.DASHBOARD);

          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: generatedSummary,
            scoreTableMd: finalScoreTable,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));
          safeClose();
        } catch (llmError) {
          log.error('生成失败:', llmError instanceof Error ? llmError.message : llmError);

          const fallbackSummary = generatedSummary || `# 员工访谈纪要\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n${manualAnswersSummary}${audioTranscription ? `\n---\n## 录音转写内容\n\n${audioTranscription}\n` : ''}`;
          const fallbackScore = generatedScoreTable || '';

          await client.from('interview_records').update({
            summary_md: fallbackSummary,
            score_table_md: fallbackScore,
            answers: { ...(record.answers || {}) },
            status: 'completed',
            updated_at: new Date().toISOString(),
          }).eq('id', recordId);

          safeEnqueue(encoder.encode(sseData({ type: 'error', error: `生成过程中出错: ${llmError instanceof Error ? llmError.message : '未知错误'}` })));
          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: fallbackSummary,
            scoreTableMd: fallbackScore,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));
          safeClose();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Transfer-Encoding': 'chunked',
      },
    });
  } catch (error) {
    console.error('[Generate] 外层错误:', error);
    return new Response(sseData({ type: 'error', error: (error as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }
}
