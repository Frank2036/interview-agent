import { NextRequest } from 'next/server';
import { requireAdminRole } from '@/lib/auth';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { LLM_MODEL } from '@/lib/llm-model';
import {
  getScoreDescription,
  SCORE_SYSTEM_PROMPT,
  SUMMARY_SYSTEM_PROMPT,
  buildScorableQuestionsList,
  buildScoreUserPrompt,
  buildSummaryUserPrompt,
  parseScoreTableToAnswers,
  applyManualRatingsToScoreTable,
} from '../score-prompt';

// 结构化日志辅助：所有日志自动带 recordId 前缀，便于生产环境按记录追踪
function createLogger(recordId: string) {
  const prefix = `[UpdateScore:${recordId.substring(0, 8)}]`;
  return {
    info: (msg: string, ...args: unknown[]) => console.info(`${prefix} ${msg}`, ...args),
    warn: (msg: string, ...args: unknown[]) => console.warn(`${prefix} ${msg}`, ...args),
    error: (msg: string, ...args: unknown[]) => console.error(`${prefix} ${msg}`, ...args),
  };
}

// 更新打分表可能耗时较长
export const maxDuration = 300;

function sseData(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

// 构建完整问题清单（纪要需要所有问题，含不评分的）
function buildAllQuestionsList(
  questions: Array<{ category: string; question_order: number; title: string }>
): string {
  const catGroups: Record<string, typeof questions> = {};
  questions.forEach(q => {
    const cat = q.category || '未分类';
    if (!catGroups[cat]) catGroups[cat] = [];
    catGroups[cat].push(q);
  });
  let result = '';
  Object.entries(catGroups).forEach(([category, qs]) => {
    result += `${category}：`;
    result += qs.map(q => `${q.question_order}. ${q.title}`).join('、');
    result += '\n';
  });
  return result;
}

/**
 * POST /api/generate/update-score
 *
 * 基于已有的访谈纪要 + 补充信息，只重新生成打分表（SSE流式）
 * 不重新生成纪要
 */
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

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

    // === 如果没有纪要，尝试从录音自动生成 ===
    let summaryMd = record.summary_md || '';
    const needGenerateSummary = !summaryMd && !!record.audio_zip_path;
    if (!summaryMd && !record.audio_zip_path) {
      return new Response(sseData({ type: 'error', error: '该记录没有访谈纪要和录音，无法更新打分表。请先上传录音或录入访谈纪要。' }), {
        status: 400,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }
    if (needGenerateSummary) {
      log.info(`无纪要但有录音(${record.audio_zip_path})，将在流中先自动生成纪要`);
    }

    // 获取所有问题
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('*')
      .order('category_order', { ascending: true })
      .order('question_order', { ascending: true });

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);

    const answers = record.answers || {};

    // 构建问题清单（用于手动回答摘要，包含所有问题）
    const catGroups: Record<string, typeof questions> = {};
    questions.forEach((q: { category: string }) => {
      const cat = q.category || '未分类';
      if (!catGroups[cat]) catGroups[cat] = [];
      catGroups[cat].push(q);
    });

    // 构建用户手动输入的回答摘要
    // 更新打分表时，只传文本证据和人工确认评分，不传旧的LLM生成评分（避免锚定旧分数）
    let manualAnswersSummary = '';
    let hasManualContent = false;
    Object.entries(catGroups).forEach(([category, qs]) => {
      let categoryHasContent = false;
      let categoryText = `\n### ${category}\n`;
      qs.forEach((q: { id: string; question_order: number; title: string }) => {
        const answer = (answers[q.id] || {}) as Record<string, unknown>;
        const knowledgeExp = (answer.knowledgeExperience || answer.answerText || answer.description || '') as string;
        const rating = (answer.rating || answer.score || 0) as number;
        const isManualOverride = answer.manual_override === true;
        if (knowledgeExp || (rating > 0 && isManualOverride)) {
          hasManualContent = true;
          categoryHasContent = true;
          categoryText += `\n**${q.question_order}. ${q.title}**\n`;
          // 仅传人工确认的评分（manual_override=true），避免LLM锚定在旧生成分数上
          if (rating > 0 && isManualOverride) {
            categoryText += `- 评分: ${rating}分 - ${getScoreDescription(rating)}（人工确认，请保留）\n`;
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

    // 补充信息
    const additionalInfo = (record.additional_info || '').trim();

    // 仅包含可评分问题的清单（过滤 has_rating=false 的问题）
    const scorableQuestionsList = buildScorableQuestionsList(questions);

    // === SSE 流式生成 ===
    const encoder = new TextEncoder();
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
          // === 如果没有纪要，先自动从录音生成纪要 ===
          if (needGenerateSummary) {
            safeEnqueue(encoder.encode(sseData({ type: 'status', message: '未发现访谈纪要，正在从录音自动生成...' })));

            try {
              // Step 1: ASR 转写
              const { getSupabaseClient } = await import('@/storage/database/supabase-client');
              const supabase = getSupabaseClient();
              const audioPath = record.audio_zip_path!;

              // 下载录音文件
              const { data: audioData, error: downloadError } = await supabase.storage
                .from('interview-audios')
                .download(audioPath);

              if (downloadError || !audioData) {
                throw new Error(`下载录音失败: ${downloadError?.message || '文件不存在'}`);
              }

              const audioBuffer = Buffer.from(await audioData.arrayBuffer());
              const audioBase64 = audioBuffer.toString('base64');

              safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在语音转写...' })));

              const { ASRClient } = await import('coze-coding-dev-sdk');
              const asrClient = new ASRClient();
              const asrResult = await asrClient.recognize({
                base64Data: audioBase64,
              });

              const transcribedText = asrResult.text || '';
              if (!transcribedText.trim()) {
                throw new Error('语音转写结果为空，无法生成纪要');
              }

              log.info(`ASR转写完成，文本长度: ${transcribedText.length}`);

              // Step 2: LLM 生成纪要（使用共享 prompt，与正常调研流程格式一致）
              safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成访谈纪要...' })));

              const { LLMClient: SummaryLLMClient } = await import('coze-coding-dev-sdk');
              const summaryClient = new SummaryLLMClient(config, customHeaders);

              // 构建完整问题清单（纪要需要覆盖所有问题，包括不评分的）
              const allQuestionsList = buildAllQuestionsList(questions);

              const summaryMessages = [
                { role: 'system' as const, content: SUMMARY_SYSTEM_PROMPT },
                { role: 'user' as const, content: buildSummaryUserPrompt({
                  employeeName: record.employee_name,
                  department: record.department,
                  position: record.position,
                  interviewDate: record.interview_date,
                  interviewer: record.interviewer || undefined,
                  questionsList: allQuestionsList,
                  manualAnswersSummary,
                  hasManualContent,
                  transcribedText: transcribedText,
                }) },
              ];

              let summaryContent = '';
              const summaryStream = summaryClient.stream(summaryMessages, {
                model: LLM_MODEL,
                temperature: 0.3,
              });

              for await (const chunk of summaryStream) {
                if (chunk.content) {
                  summaryContent += chunk.content;
                  safeEnqueue(encoder.encode(sseData({
                    type: 'summary_chunk',
                    content: chunk.content,
                  })));
                }
              }

              // Step 3: 保存纪要到数据库
              if (summaryContent.trim()) {
                summaryMd = summaryContent;
                const { error: updateError } = await supabase
                  .from('interview_records')
                  .update({ summary_md: summaryMd, updated_at: new Date().toISOString() })
                  .eq('id', recordId);

                if (updateError) {
                  log.error('[UpdateScore] 保存纪要失败:', updateError.message);
                } else {
                  log.info('纪要自动生成并保存成功');
                }
              }

              safeEnqueue(encoder.encode(sseData({ type: 'status', message: '纪要生成完成，正在生成打分表...' })));
            } catch (summaryError) {
              const errMsg = summaryError instanceof Error ? summaryError.message : '未知错误';
              log.error('[UpdateScore] 自动生成纪要失败:', errMsg);
              safeEnqueue(encoder.encode(sseData({ type: 'error', error: `自动生成纪要失败: ${errMsg}` })));
              safeClose();
              return;
            }
          }

          // === 纪要已就绪，延迟构造打分表 prompt ===
          const scoreUserPrompt = buildScoreUserPrompt({
            employeeName: record.employee_name,
            department: record.department,
            position: record.position,
            scorableQuestionsList,
            summaryText: summaryMd,
            additionalInfo,
            hasManualContent,
            manualAnswersSummary,
          });

          const scoreMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            { role: 'system', content: SCORE_SYSTEM_PROMPT },
            { role: 'user', content: scoreUserPrompt },
          ];

          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在更新能力打分表...' })));

          const llmClient = new LLMClient(config, customHeaders);
          const scoreStream = llmClient.stream(scoreMessages, {
            model: LLM_MODEL,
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

          log.info(`打分表生成完成, 长度=${generatedScoreTable.length}`);

          // 如果打分表为空
          if (!generatedScoreTable) {
            generatedScoreTable = `# 员工能力评估打分表\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n> 打分表更新失败，请重试。`;
          }

          // === 解析打分表，将评分回写到 answers ===
          const updatedAnswers = parseScoreTableToAnswers(generatedScoreTable, questions, record.answers || {});
          log.info(`评分回写完成, answers条目数=${Object.keys(updatedAnswers).length}`);

          // === 将手动评分覆盖到打分表 Markdown，确保数据源一致 ===
          const finalScoreTable = applyManualRatingsToScoreTable(generatedScoreTable, questions, updatedAnswers);

          // 保存到数据库（更新打分表、answers 和状态）
          const { error: updateError } = await client
            .from('interview_records')
            .update({
              score_table_md: finalScoreTable,
              answers: updatedAnswers,
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          if (updateError) {
            log.error('[UpdateScore] 保存失败:', updateError.message);
          } else {
            // 数据已变更，清除 dashboard 缓存
            clearCache(CACHE_KEYS.DASHBOARD);
          }

          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            scoreTableMd: finalScoreTable,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

        } catch (error) {
          log.error('[UpdateScore] 生成失败:', error);
          safeEnqueue(encoder.encode(sseData({
            type: 'error',
            error: error instanceof Error ? error.message : '更新打分表失败',
          })));
        } finally {
          safeClose();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error) {
    console.error('[UpdateScore] 外层错误:', error);
    return new Response(sseData({ type: 'error', error: '服务器内部错误' }), {
      status: 500,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }
}
