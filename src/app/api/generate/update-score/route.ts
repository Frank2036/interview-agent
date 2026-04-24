import { NextRequest } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';

// 更新打分表可能耗时较长
export const maxDuration = 300;

function sseData(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

const SCORE_LEVELS = [
  { score: 5, level: '资深', description: '领导过多个大型项目，能够输出方法论' },
  { score: 4, level: '专家', description: '领导过大型项目，能指导初级员工' },
  { score: 3, level: '应用', description: '领导过1-2个项目' },
  { score: 2, level: '参与', description: '在指导下参与过相关项目' },
  { score: 1, level: '了解', description: '对该能力项有基础认知' },
];

function getScoreDescription(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? `${level.level}(${level.description})` : '了解';
}

/**
 * POST /api/generate/update-score
 *
 * 基于已有的访谈纪要 + 补充信息，只重新生成打分表（SSE流式）
 * 不重新生成纪要
 */
export async function POST(request: NextRequest) {
  try {
    const { recordId } = await request.json();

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
      console.info(`[UpdateScore] 无纪要但有录音(${record.audio_zip_path})，将在流中先自动生成纪要`);
    }

    // 获取所有问题
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('*')
      .order('category_order', { ascending: true })
      .order('question_order', { ascending: true });

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);

    const answers = record.answers || {};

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

    // 构建用户手动输入的回答摘要
    let manualAnswersSummary = '';
    let hasManualContent = false;
    Object.entries(catGroups).forEach(([category, qs]) => {
      let categoryHasContent = false;
      let categoryText = `\n### ${category}\n`;
      qs.forEach((q: { id: string; question_order: number; title: string }) => {
        const answer = (answers[q.id] || {}) as Record<string, unknown>;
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

    // 补充信息
    const additionalInfo = (record.additional_info || '').trim();

    // === LLM 打分表 prompt ===
    const scoreSystemPrompt = `你是一位专业的企业人才评估顾问。你需要根据访谈纪要和补充信息为员工的每个能力项评分。

评分标准（严格对照，不可放宽）：
- 5分(资深)：领导过多个大型项目，能够输出方法论
- 4分(专家)：领导过大型项目，能指导初级员工
- 3分(应用)：领导过1-2个项目
- 2分(参与)：在指导下参与过相关项目
- 1分(了解)：对该能力项有基础认知
- 0分：纪要和补充信息中完全没有提及，无法判断

⚠️ 评分注意事项：
- 核心原则：无明确证据不给分。评分必须基于纪要和补充信息中明确提到的具体经验证据，不能因为"沾边"或"可能了解"就给分
- 补充信息是对访谈纪要的重要补充，可能包含纪要中未涵盖的能力项信息，应与纪要内容同等重视
- 3分的关键门槛是"能独立完成常规任务"，仅参与过项目但无法独立完成工作不应给3分
- 4分需要"具备多个成功项目经验"，仅有1-2个项目经验最多给3分
- 5分需要"输出方法论并赋能团队"且"交付成果被客户高度认可"，缺少任一条件最多给4分
- 2分（参与）要求"在指导下参与过相关项目"，如果没有证据表明员工参与过该项目类型，不应给2分，应给1分（了解）

能力类型评分侧重点（根据能力维度调整"独立完成"的含义）：
- 咨询类能力（规划设计咨询）：侧重方法论输出、客户沟通、行业洞察、方案交付质量。"独立完成"指能独立输出咨询方案并获得客户认可
- 技术类能力（技术服务）：侧重技术实现和技术管理能力，包括系统开发、架构设计、技术选型、代码编写、系统部署、集成调试、故障排查等。"独立完成"指能独立完成技术交付工作（系统开发/部署/调试等），而非仅完成方案编制
- 运维类能力（运营运维服务）：侧重流程规范、稳定保障、应急响应、持续优化。"独立完成"指能独立处理运维事件并保障系统稳定运行

🔴 技术类能力严格区分规则（极其重要）：
技术类能力（技术服务下的所有子类，包括基础设施、数据管理、人工智能、应用系统、行业方案、定制开发、信创方案）评估的是【技术实现和技术管理能力】，不是方案编制能力。以下情况必须严格扣分：
- 如果员工仅有方案编制/规划咨询/售前支持经验，而没有实际技术实现经验（系统开发、架构设计、代码编写、系统部署、故障排查等），该技术能力项应给1分（了解）
- "做过行业方案"不等于"具备该行业的技术实现能力"。例如：能编写政府信息化规划方案，不等于能独立完成政府信息系统的技术开发和部署
- 如果纪要中明确提到"仅有咨询/方案编制经验，缺乏技术实现经验"，该技术能力项应给1分（了解），不可给2分或更高
- 售前对接、标书制作、项目投标等支持性工作不属于技术实现经验，不能作为技术能力的评分依据

输出格式要求：严格输出Markdown表格，包含以下列：序号、能力维度、能力项、评分、等级、评分依据（简要说明为什么给这个分，需体现对应能力类型的侧重点，技术类能力必须区分技术实现经验与方案编制经验）

最后附上备注说明评分来源。`;

    const scoreUserPrompt = `请根据以下访谈纪要和补充信息，为员工的每个能力项评分。

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}

能力评估问题清单：
${questionsList}

访谈纪要：
${summaryMd}

${additionalInfo ? `\n【补充信息】（由访谈人员提供的额外信息，与纪要同等重要）：\n${additionalInfo}\n` : ''}
${hasManualContent ? `\n注意：以下为用户手动输入的评分，必须优先尊重：\n${manualAnswersSummary}` : ''}

请为每个能力项给出评分，并简要说明评分依据。如果纪要和补充信息中都没有提及某个能力项，评分给0分，评分依据写"未涉及"。`;

    const scoreMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: scoreSystemPrompt },
      { role: 'user', content: scoreUserPrompt },
    ];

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

              // 推断MIME类型
              const ext = audioPath.split('.').pop()?.toLowerCase() || 'webm';
              const mimeMap: Record<string, string> = {
                webm: 'audio/webm', mp3: 'audio/mp3', mpeg: 'audio/mpeg',
                wav: 'audio/wav', m4a: 'audio/x-m4a', ogg: 'audio/ogg',
                flac: 'audio/flac', opus: 'audio/opus',
              };
              const audioMime = mimeMap[ext] || 'audio/webm';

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

              console.info(`[UpdateScore] ASR转写完成，文本长度: ${transcribedText.length}`);

              // Step 2: LLM 生成纪要
              safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在生成访谈纪要...' })));

              const { LLMClient: SummaryLLMClient } = await import('coze-coding-dev-sdk');
              const summaryClient = new SummaryLLMClient(config, customHeaders);

              const summarySystemPrompt = `你是一位专业的访谈纪要撰写专家。请根据以下访谈录音转写文本，撰写一份结构化的访谈纪要。

要求：
1. 纪要应包含：访谈对象基本信息、各维度能力分析
2. 按能力分类组织内容，每个能力项分析：具体经验与项目经历、能力水平判断
3. 客观、准确，基于转写内容，不做臆断
4. 使用Markdown格式`;

              const summaryMessages = [
                { role: 'system' as const, content: summarySystemPrompt },
                { role: 'user' as const, content: `访谈对象：${record.employee_name}（${record.department} / ${record.position}）\n访谈日期：${record.interview_date}\n\n访谈录音转写文本：\n${transcribedText}` },
              ];

              let summaryContent = '';
              const summaryStream = summaryClient.stream(summaryMessages, {
                model: 'doubao-seed-2-0-pro-260215',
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
                  console.error('[UpdateScore] 保存纪要失败:', updateError.message);
                } else {
                  console.info('[UpdateScore] 纪要自动生成并保存成功');
                }
              }

              safeEnqueue(encoder.encode(sseData({ type: 'status', message: '纪要生成完成，正在生成打分表...' })));
            } catch (summaryError) {
              const errMsg = summaryError instanceof Error ? summaryError.message : '未知错误';
              console.error('[UpdateScore] 自动生成纪要失败:', errMsg);
              safeEnqueue(encoder.encode(sseData({ type: 'error', error: `自动生成纪要失败: ${errMsg}` })));
              safeClose();
              return;
            }
          }

          safeEnqueue(encoder.encode(sseData({ type: 'status', message: '正在更新能力打分表...' })));

          const llmClient = new LLMClient(config, customHeaders);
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

          console.info(`[UpdateScore] 打分表生成完成, 长度=${generatedScoreTable.length}`);

          // 如果打分表为空
          if (!generatedScoreTable) {
            generatedScoreTable = `# 员工能力评估打分表\n\n**员工姓名**: ${record.employee_name}\n**部门**: ${record.department}\n**职位**: ${record.position}\n**访谈日期**: ${record.interview_date}\n\n> 打分表更新失败，请重试。`;
          }

          // === 解析打分表，将评分回写到 answers ===
          const updatedAnswers = { ...(record.answers || {}) };
          if (generatedScoreTable) {
            const scoreLines = generatedScoreTable.split('\n');
            for (const line of scoreLines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('|')) continue;
              if (trimmed.includes('序号') || trimmed.match(/^\|[\s\-|:]+\|$/)) continue;

              const cells = trimmed.split('|').map(c => c.trim()).filter(c => c);
              if (cells.length >= 4) {
                const title = cells[2]; // 能力项
                const scoreStr = cells[3]; // 评分
                const score = parseInt(scoreStr, 10);
                if (title && !isNaN(score) && score >= 1 && score <= 5) {
                  const matchedQ = questions.find((q: { title: string }) => q.title === title);
                  if (matchedQ) {
                    const qId = matchedQ.id;
                    if (!updatedAnswers[qId]) {
                      updatedAnswers[qId] = { knowledgeExperience: '', rating: score };
                    } else {
                      const existing = updatedAnswers[qId] as Record<string, unknown>;
                      // 只在原有 rating 为空时回写，不覆盖手动评分
                      if (existing.rating == null || (typeof existing.rating === 'number' && existing.rating === 0)) {
                        existing.rating = score;
                      }
                    }
                  }
                }
              }
            }
            console.info(`[UpdateScore] 评分回写完成, answers条目数=${Object.keys(updatedAnswers).length}`);
          }

          // 保存到数据库（只更新打分表和answers，不动纪要）
          const { error: updateError } = await client
            .from('interview_records')
            .update({
              score_table_md: generatedScoreTable,
              answers: updatedAnswers,
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          if (updateError) {
            console.error('[UpdateScore] 保存失败:', updateError.message);
          } else {
            // 数据已变更，清除 dashboard 缓存
            clearCache(CACHE_KEYS.DASHBOARD);
          }

          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            scoreTableMd: generatedScoreTable,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

        } catch (error) {
          console.error('[UpdateScore] 生成失败:', error);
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
