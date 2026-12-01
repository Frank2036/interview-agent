/**
 * 访谈纪要生成核心步骤
 * 从 generate/route.ts 抽取，每个步骤为独立函数
 */

import { LLMClient, ASRClient, Config } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { LLM_MODEL } from '@/lib/llm-model';
import {
  SUMMARY_SYSTEM_PROMPT,
  SCORE_SYSTEM_PROMPT,
  buildScorableQuestionsList,
  buildSummaryUserPrompt,
  buildScoreUserPrompt,
  parseScoreTableToAnswers,
  applyManualRatingsToScoreTable,
} from './score-prompt';

type Logger = { info: (msg: string, ...args: unknown[]) => void; warn: (msg: string, ...args: unknown[]) => void; error: (msg: string, ...args: unknown[]) => void };

/**
 * Step 1: 下载录音文件并转换为支持格式
 */
export async function downloadAndConvertAudio(
  audioPath: string,
  log: Logger,
): Promise<{ audioBuffer: Buffer; audioFormat: string } | null> {
  const supabase = getSupabaseClient();
  const { data: audioData, error: downloadError } = await supabase.storage
    .from('interview-audios')
    .download(audioPath);

  if (downloadError || !audioData) {
    log.error(`下载录音失败: ${downloadError?.message || '文件不存在'}`);
    return null;
  }

  let audioBuffer = Buffer.from(await audioData.arrayBuffer());
  let audioFormat = audioPath.split('.').pop()?.toLowerCase() || 'webm';

  // 格式转换
  if (audioFormat !== 'mp3' && audioFormat !== 'wav' && audioFormat !== 'webm' && audioFormat !== 'm4a') {
    const { execFile } = await import('child_process');
    const { promisify } = await import('util');
    const { writeFile, readFile, unlink } = await import('fs/promises');
    const { join } = await import('path');
    const execFileAsync = promisify(execFile);
    const tmpIn = join('/tmp', `audio_in_${Date.now()}.${audioFormat}`);
    const tmpOut = join('/tmp', `audio_out_${Date.now()}.mp3`);
    try {
      await writeFile(tmpIn, audioBuffer);
      await execFileAsync('ffmpeg', ['-i', tmpIn, '-vn', '-ar', '16000', '-ac', '1', '-b:a', '128k', tmpOut, '-y']);
      audioBuffer = await readFile(tmpOut);
      audioFormat = 'mp3';
      log.info(`音频格式转换: ${audioPath} → mp3, 大小=${audioBuffer.length}`);
    } catch (convError) {
      log.error(`音频格式转换失败:`, convError instanceof Error ? convError.message : convError);
      // 尝试原格式
    } finally {
      await unlink(tmpIn).catch(() => {});
      await unlink(tmpOut).catch(() => {});
    }
  }

  return { audioBuffer, audioFormat };
}

/**
 * Step 2: ASR 批量转写录音
 */
export async function transcribeAudios(
  audioEntries: Array<{ path: string; format: string; questionId: string }>,
  config: Config,
  customHeaders: Record<string, string>,
  log: Logger,
): Promise<string> {
  const asrClient = new ASRClient(config, customHeaders);
  const results: string[] = [];

  for (const entry of audioEntries) {
    const downloaded = await downloadAndConvertAudio(entry.path, log);
    if (!downloaded) continue;

    const { audioBuffer } = downloaded;
    const base64Data = audioBuffer.toString('base64');

    try {
      const result = await asrClient.recognize({ base64Data });
      const text = result.text || '';
      if (text.trim()) {
        results.push(`【${entry.questionId}】${text}`);
        log.info(`ASR转写完成: ${entry.path}, 文本长度=${text.length}`);
      }
    } catch (err) {
      log.error(`ASR转写失败: ${entry.path}`, err instanceof Error ? err.message : err);
    }
  }

  return results.join('\n\n');
}

/**
 * Step 3: LLM 生成访谈纪要（流式）
 */
export async function* generateSummaryStream(
  record: {
    employee_name: string;
    department: string;
    position: string;
    interview_date: string;
    interviewer?: string;
  },
  questionsList: string,
  audioTranscription: string,
  hasManualContent: boolean,
  manualAnswersSummary: string,
  config: Config,
  customHeaders: Record<string, string>,
): AsyncGenerator<string> {
  const llmClient = new LLMClient(config, customHeaders);

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
    { role: 'user', content: buildSummaryUserPrompt({
      employeeName: record.employee_name,
      department: record.department,
      position: record.position,
      interviewDate: record.interview_date,
      interviewer: record.interviewer || undefined,
      questionsList,
      manualAnswersSummary,
      hasManualContent,
      transcribedText: audioTranscription || undefined,
    }) },
  ];

  const stream = llmClient.stream(messages, {
    model: LLM_MODEL,
    temperature: 0.3,
  });

  for await (const chunk of stream) {
    if (chunk.content) {
      yield chunk.content.toString();
    }
  }
}

/**
 * Step 4: LLM 生成打分表（流式）
 */
export async function* generateScoreTableStream(
  record: {
    employee_name: string;
    department: string;
    position: string;
  },
  questions: Array<{ category: string; question_order: number; title: string; has_rating?: boolean }>,
  summaryText: string,
  additionalInfo: string,
  hasManualContent: boolean,
  manualAnswersSummary: string,
  config: Config,
  customHeaders: Record<string, string>,
): AsyncGenerator<string> {
  const llmClient = new LLMClient(config, customHeaders);
  const scorableQuestionsList = buildScorableQuestionsList(questions);

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: SCORE_SYSTEM_PROMPT },
    { role: 'user', content: buildScoreUserPrompt({
      employeeName: record.employee_name,
      department: record.department,
      position: record.position,
      scorableQuestionsList,
      summaryText,
      additionalInfo,
      hasManualContent,
      manualAnswersSummary,
    }) },
  ];

  const stream = llmClient.stream(messages, {
    model: LLM_MODEL,
    temperature: 0.3,
  });

  for await (const chunk of stream) {
    if (chunk.content) {
      yield chunk.content.toString();
    }
  }
}

/**
 * Step 5+6: 解析评分 + 手动评分覆盖 + 保存到数据库
 */
export async function saveScoreResult(
  recordId: string,
  generatedScoreTable: string,
  generatedSummary: string,
  questions: Array<{ id: string; title: string; has_rating?: boolean }>,
  existingAnswers: Record<string, unknown>,
  log: Logger,
): Promise<{ updatedAnswers: Record<string, unknown>; finalScoreTable: string }> {
  // 解析评分回写
  const updatedAnswers = parseScoreTableToAnswers(generatedScoreTable, questions, existingAnswers);
  log.info(`评分回写完成, answers条目数=${Object.keys(updatedAnswers).length}`);

  // 手动评分覆盖打分表
  const finalScoreTable = applyManualRatingsToScoreTable(generatedScoreTable, questions, updatedAnswers);

  // 保存到数据库
  const client = getSupabaseClient();
  const { error: updateError } = await client
    .from('interview_records')
    .update({
      summary_md: generatedSummary,
      score_table_md: finalScoreTable,
      answers: updatedAnswers,
      status: 'completed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', recordId);

  if (updateError) {
    log.error(`保存失败: ${updateError.message}`);
  }

  return { updatedAnswers, finalScoreTable };
}
