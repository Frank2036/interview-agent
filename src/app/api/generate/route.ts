import { NextRequest } from 'next/server';
import { LLMClient, ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';
import {
  getScoreDescription,
  SCORE_SYSTEM_PROMPT,
  buildScorableQuestionsList,
  buildScoreUserPrompt,
  parseScoreTableToAnswers,
} from './score-prompt';

// SSE 流式生成可能耗时较长
export const maxDuration = 300; // 最长5分钟

const execFileAsync = promisify(execFile);

/**
 * 将 WebM 音频转换为 MP3 格式（ASR 不支持 WebM，仅支持 WAV/MP3/OGG OPUS/M4A）
 */
async function convertToSupportedAudio(inputBuffer: Buffer, inputFormat: string): Promise<{ buffer: Buffer; format: string }> {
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
    console.info(`[ASR] 音频转换完成: ${normalizedFormat} → mp3, 大小=${inputBuffer.length}→${outputBuffer.length}`);
    return { buffer: outputBuffer, format: 'mp3' };
  } catch (convError) {
    console.error(`[ASR] 音频格式转换失败:`, convError instanceof Error ? convError.message : convError);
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
    const { recordId, useAudio } = await request.json();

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

    // 按分类组织问题和回答
    interface CategorizedQuestion {
      q: typeof questions[0];
      answer: Record<string, unknown>;
    }
    const categories: Record<string, { questions: CategorizedQuestion[] }> = {};
    questions.forEach((q) => {
      if (!categories[q.category]) {
        categories[q.category] = { questions: [] };
      }
      const answer = (answers[q.id] || {}) as Record<string, unknown>;
      categories[q.category].questions.push({ q, answer });
    });

    // === Step 1: ASR 转写录音 ===
    let audioTranscription = '';

    const audioEntries: Array<{ storagePath: string; label: string; format: string }> = [];

    // 完整录音
    if (record.audio_zip_path) {
      audioEntries.push({ storagePath: record.audio_zip_path, label: '完整访谈录音', format: record.audio_zip_path.split('.').pop() || 'webm' });
    }

    // 逐题录音
    if (audios && audios.length > 0) {
      for (const audio of audios as Array<{ storage_path: string; question_id: string }>) {
        const matchedQuestion = questions.find((q: { id: string }) => q.id === audio.question_id);
        const label = matchedQuestion ? `问题${matchedQuestion.question_order}.${matchedQuestion.title}` : '录音';
        const format = audio.storage_path.split('.').pop() || 'webm';
        audioEntries.push({ storagePath: audio.storage_path, label, format });
      }
    }

    console.info(`[Generate] 共收集${audioEntries.length}条待转写录音`);

    if (audioEntries.length > 0) {
      const asrClient = new ASRClient(config, customHeaders);
      const transcriptionParts: string[] = [];

      for (const entry of audioEntries) {
        try {
          const { data: fileData, error: downloadError } = await client.storage
            .from('interview-audios')
            .download(entry.storagePath);

          if (downloadError || !fileData) {
            console.error(`[ASR] 下载录音失败 [${entry.label}]:`, downloadError?.message);
            continue;
          }

          const arrayBuffer = await (fileData as Blob).arrayBuffer();
          let audioBuffer: Buffer = Buffer.from(arrayBuffer);
          console.info(`[ASR] 下载完成: ${entry.label}, 大小=${audioBuffer.length}字节`);

          const converted = await convertToSupportedAudio(audioBuffer, entry.format);
          audioBuffer = converted.buffer;

          const base64Data = audioBuffer.toString('base64');
          console.info(`[ASR] 开始转写: ${entry.label}, base64长度=${base64Data.length}`);

          const result = await asrClient.recognize({
            uid: recordId,
            base64Data,
          });

          console.info(`[ASR] 转写完成: ${entry.label}, text长度=${result.text?.length || 0}`);
          if (result.text?.trim()) {
            transcriptionParts.push(`【${entry.label}】\n${result.text.trim()}`);
          }
        } catch (asrError) {
          console.error(`[ASR] 转写失败 [${entry.label}]:`, asrError instanceof Error ? asrError.message : asrError);
        }
      }

      if (transcriptionParts.length > 0) {
        audioTranscription = transcriptionParts.join('\n\n');
        console.info(`[Generate] ASR转写总长度=${audioTranscription.length}`);
      }
    }

    // 构建用户手动输入的回答摘要
    let manualAnswersSummary = '';
    let hasManualContent = false;
    Object.entries(categories).forEach(([category, data]) => {
      let categoryHasContent = false;
      let categoryText = `\n### ${category}\n`;
      data.questions.forEach(({ q, answer }) => {
        const knowledgeExp = (answer.knowledgeExperience || answer.answerText || answer.description || '') as string;
        const rating = (answer.rating || answer.score || 0) as number;
        if (knowledgeExp || rating > 0) {
          hasManualContent = true;
          categoryHasContent = true;
          categoryText += `\n**${q.question_order}. ${q.title}**\n`;
          if (rating > 0) {
            categoryText += `- 评分: ${rating}分 - ${getScoreDescription(rating)}\n`;
          }
          if (knowledgeExp) {
            categoryText += `- 描述: ${knowledgeExp}\n`;
          }
        }
      });
      if (categoryHasContent) {
        manualAnswersSummary += categoryText;
      }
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

    // === Step 2: LLM 生成访谈纪要 ===
    const llmClient = new LLMClient(config, customHeaders);

    const summarySystemPrompt = `你是一位专业的企业人才评估顾问，负责根据员工访谈内容撰写客观详实的访谈纪要。

要求：
1. 纪要必须客观忠实反映访谈内容，不要臆造或过度推断
2. 纪要应详细完整，覆盖访谈中提到的每个能力维度
3. 每个能力项的分析应包含：员工的具体经验描述、项目经历、能力水平判断
4. 如果录音转写中有口语化表达，需要整理为书面语，但保留原意
5. 结构清晰，按能力维度分类组织
6. 手动输入的回答和评分优先级高于录音转写内容，如两者有冲突，以手动输入为准

⚠️ 能力区分要求（极其重要）：
本系统将能力分为三大类，纪要中必须严格区分，不可混用：
- 咨询类（规划设计咨询）：评估的是方案编制、方法论输出、客户沟通等咨询工作能力
- 技术类（技术服务）：评估的是技术实现和技术管理能力——即能否动手完成系统开发、部署、集成、调试等技术交付工作
- 运维类（运营运维服务）：评估的是运维保障、流程规范、应急响应等运维工作能力

对于技术类能力，如果员工的经验仅限于编写方案文档、参与规划研讨、做售前支持等咨询性工作，而没有实际的技术实现和技术管理经验（如系统开发、架构设计、技术选型、代码编写、系统部署、故障排查等），纪要中必须明确指出"该能力项仅有咨询/方案编制经验，缺乏技术实现经验"，不可将咨询经验等同于技术实现能力。

纪要结构：
- 一、员工基本信息（表格）
- 二、各维度能力分析（按分类详细展开，每个能力项都要分析，严格区分咨询经验与技术实现经验）
- 三、核心优势总结
- 四、待提升领域
- 五、发展建议

请直接输出Markdown格式，不要包含任何解释性文字。`;

    const summaryUserPrompt = `请根据以下访谈数据撰写访谈纪要。

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}
- 访谈日期：${record.interview_date}
${record.interviewer ? `- 访谈人：${record.interviewer}` : ''}

能力评估问题清单：
${questionsList}
${hasManualContent ? `\n【用户手动输入】访谈回答（优先级最高）：\n${manualAnswersSummary}` : ''}
${audioTranscription ? `\n【录音转写内容】：\n${audioTranscription}` : ''}

请撰写详实客观的访谈纪要，每个提到的能力项都应有具体分析。`;

    const summaryMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: summarySystemPrompt },
      { role: 'user', content: summaryUserPrompt },
    ];

    // === Step 3: LLM 从纪要生成打分表的 prompt ===
    // 仅传入需要评分的问题（has_rating !== false）
    const scorableQuestionsList = buildScorableQuestionsList(questions);

    // 创建SSE流
    const encoder = new TextEncoder();
    let generatedSummary = '';
    let generatedScoreTable = '';
    let controllerClosed = false;

    const stream = new ReadableStream({
      async start(controller) {
        const safeEnqueue = (data: Uint8Array) => {
          if (!controllerClosed) {
            try {
              controller.enqueue(data);
            } catch {
              controllerClosed = true;
            }
          }
        };

        const safeClose = () => {
          if (!controllerClosed) {
            try { controller.close(); } catch { /* already closed */ }
            controllerClosed = true;
          }
        };

        try {
          // === 流式生成纪要 ===
          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成访谈纪要...' })));

          const summaryStream = llmClient.stream(summaryMessages, {
            model: 'doubao-seed-2-0-pro-260215',
            temperature: 0.7,
          });

          for await (const chunk of summaryStream) {
            if (chunk.content) {
              const text = chunk.content.toString();
              generatedSummary += text;
              safeEnqueue(encoder.encode(sseData({ type: 'summary_chunk', content: text })));
            }
            if (controllerClosed) break;
          }

          if (controllerClosed) { safeClose(); return; }

          console.info(`[Generate] 纪要生成完成, 长度=${generatedSummary.length}`);

          // === 从纪要生成打分表 ===
          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成能力打分表...' })));

          const additionalInfo = (record.additional_info || '').trim();

          const scoreUserPrompt = buildScoreUserPrompt({
            employeeName: record.employee_name,
            department: record.department,
            position: record.position,
            scorableQuestionsList,
            summaryText: generatedSummary,
            additionalInfo,
            hasManualContent,
            manualAnswersSummary,
          });

          const scoreMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            { role: 'system', content: SCORE_SYSTEM_PROMPT },
            { role: 'user', content: scoreUserPrompt },
          ];

          const scoreStream = llmClient.stream(scoreMessages, {
            model: 'doubao-seed-2-0-pro-260215',
            temperature: 0.3,
          });

          for await (const chunk of scoreStream) {
            if (chunk.content) {
              const text = chunk.content.toString();
              generatedScoreTable += text;
              safeEnqueue(encoder.encode(sseData({ type: 'score_chunk', content: text })));
            }
            if (controllerClosed) break;
          }

          if (controllerClosed) { safeClose(); return; }

          console.info(`[Generate] 打分表生成完成, 长度=${generatedScoreTable.length}`);

          // 如果打分表为空，用纪要内容兜底
          if (!generatedScoreTable) {
            generatedScoreTable = `# 员工能力评估打分表\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n> 打分表生成失败，请参考访谈纪要手动评分。`;
          }

          // 如果纪要为空，用手动回答兜底
          if (!generatedSummary) {
            generatedSummary = `# 员工访谈纪要\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n${manualAnswersSummary}${audioTranscription ? `\n---\n## 录音转写内容\n\n${audioTranscription}\n` : ''}`;
          }

          // === 解析打分表，将评分回写到 answers ===
          const updatedAnswers = parseScoreTableToAnswers(generatedScoreTable, questions, record.answers || {});
          console.info(`[Generate] 评分回写完成, answers条目数=${Object.keys(updatedAnswers).length}`);

          // 保存到数据库
          const { error: updateError } = await client
            .from('interview_records')
            .update({
              summary_md: generatedSummary,
              score_table_md: generatedScoreTable,
              answers: updatedAnswers,
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          if (updateError) {
            console.error('[Generate] 保存失败:', updateError.message);
          } else {
            // 数据已变更，清除 dashboard 缓存
            clearCache(CACHE_KEYS.DASHBOARD);
          }

          // 发送完成信号
          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: generatedSummary,
            scoreTableMd: generatedScoreTable,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

          safeClose();
        } catch (llmError) {
          console.error('[Generate] 生成失败:', llmError instanceof Error ? llmError.message : llmError);

          // 降级：保存已有内容
          const fallbackSummary = generatedSummary || `# 员工访谈纪要\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n${manualAnswersSummary}${audioTranscription ? `\n---\n## 录音转写内容\n\n${audioTranscription}\n` : ''}`;
          const fallbackScore = generatedScoreTable || '';

          await client
            .from('interview_records')
            .update({
              summary_md: fallbackSummary,
              score_table_md: fallbackScore,
              answers: { ...(record.answers || {}) },
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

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
    console.error('生成访谈纪要失败:', error);
    return new Response(sseData({ type: 'error', error: (error as Error).message }), {
      status: 500,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }
}
