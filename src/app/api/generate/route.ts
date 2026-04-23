import { NextRequest } from 'next/server';
import { LLMClient, ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';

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

// 评分标准（与PPT一致，包含完整约束条件）
const SCORE_LEVELS = [
  { score: 5, level: '专家级', description: '能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队，过往交付成果被客户高度认可' },
  { score: 4, level: '熟练级', description: '精通对应技术能力项，能独立负责核心模块交付，具备多个成功项目经验，可指导初级员工解决问题' },
  { score: 3, level: '应用级', description: '熟练掌握对应技术能力项，能独立完成常规任务，具备1-2个相关项目经验，遇到复杂问题需上级或专家协助' },
  { score: 2, level: '了解级', description: '了解对应技术能力项的基础操作，能在指导下完成简单任务，缺乏独立项目经验' },
  { score: 1, level: '未知', description: '对对应技术能力项仅有基础认知，无法独立开展工作，需要全程指导' },
];

function getScoreDescription(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? `${level.level}(${level.description})` : '未知';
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
    const scoreSystemPrompt = `你是一位专业的企业人才评估顾问。你需要根据访谈纪要为员工的每个能力项评分。

评分标准（严格对照，不可放宽）：
- 5分(专家级)：能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队，过往交付成果被客户高度认可
- 4分(熟练级)：精通对应技术能力项，能独立负责核心模块交付，具备多个成功项目经验，可指导初级员工解决问题
- 3分(应用级)：熟练掌握对应技术能力项，能独立完成常规任务，具备1-2个相关项目经验，遇到复杂问题需上级或专家协助
- 2分(了解级)：了解对应技术能力项的基础操作，能在指导下完成简单任务，缺乏独立项目经验
- 1分(未知)：对对应技术能力项仅有基础认知，无法独立开展工作，需要全程指导
- 0分：纪要中完全没有提及，无法判断

⚠️ 评分注意事项：
- 核心原则：无明确证据不给分。评分必须基于纪要中明确提到的具体经验证据，不能因为"沾边"或"可能了解"就给分
- 3分的关键门槛是"能独立完成常规任务"，仅参与过项目但无法独立完成工作不应给3分
- 4分需要"具备多个成功项目经验"，仅有1-2个项目经验最多给3分
- 5分需要"输出方法论并赋能团队"且"交付成果被客户高度认可"，缺少任一条件最多给4分
- 2分（了解级）要求"能在指导下完成简单任务"，如果纪要中没有证据表明员工能在指导下完成该能力项的简单任务，不应给2分，应给1分（未知）

能力类型评分侧重点（根据能力维度调整"独立完成"的含义）：
- 咨询类能力（规划设计咨询）：侧重方法论输出、客户沟通、行业洞察、方案交付质量。"独立完成"指能独立输出咨询方案并获得客户认可
- 技术类能力（技术服务）：侧重技术实现和技术管理能力，包括系统开发、架构设计、技术选型、代码编写、系统部署、集成调试、故障排查等。"独立完成"指能独立完成技术交付工作（系统开发/部署/调试等），而非仅完成方案编制
- 运维类能力（运营运维服务）：侧重流程规范、稳定保障、应急响应、持续优化。"独立完成"指能独立处理运维事件并保障系统稳定运行

🔴 技术类能力严格区分规则（极其重要）：
技术类能力（技术服务下的所有子类，包括基础设施、数据管理、人工智能、应用系统、行业方案、定制开发、信创方案）评估的是【技术实现和技术管理能力】，不是方案编制能力。以下情况必须严格扣分：
- 如果员工仅有方案编制/规划咨询/售前支持经验，而没有实际技术实现经验（系统开发、架构设计、代码编写、系统部署、故障排查等），该技术能力项应给1分（未知）
- "做过行业方案"不等于"具备该行业的技术实现能力"。例如：能编写政府信息化规划方案，不等于能独立完成政府信息系统的技术开发和部署
- 如果纪要中明确提到"仅有咨询/方案编制经验，缺乏技术实现经验"，该技术能力项应给1分（未知），不可给2分或更高
- 售前对接、标书制作、项目投标等支持性工作不属于技术实现经验，不能作为技术能力的评分依据

输出格式要求：严格输出Markdown表格，包含以下列：序号、能力维度、能力项、评分、等级、评分依据（简要说明为什么给这个分，需体现对应能力类型的侧重点，技术类能力必须区分技术实现经验与方案编制经验）

最后附上备注说明评分来源。`;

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

          const scoreUserPrompt = `请根据以下访谈纪要，为员工的每个能力项评分。

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}

能力评估问题清单：
${questionsList}

访谈纪要：
${generatedSummary}

${hasManualContent ? `\n注意：以下为用户手动输入的评分，必须优先尊重：\n${manualAnswersSummary}` : ''}

请为每个能力项给出评分，并简要说明评分依据。如果纪要中没有提及某个能力项，评分给0分，评分依据写"未涉及"。`;

          const scoreMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
            { role: 'system', content: scoreSystemPrompt },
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
                  // 通过问题标题查找 questionId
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
            console.info(`[Generate] 评分回写完成, answers条目数=${Object.keys(updatedAnswers).length}`);
          }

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
