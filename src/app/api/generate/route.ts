import { NextRequest } from 'next/server';
import { LLMClient, ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, readFile, unlink } from 'fs/promises';
import { join } from 'path';

const execFileAsync = promisify(execFile);

/**
 * 将 WebM 音频转换为 MP3 格式（ASR 不支持 WebM，仅支持 WAV/MP3/OGG OPUS/M4A）
 * 如果输入已经是支持的格式，则直接返回原 Buffer
 */
async function convertToSupportedAudio(inputBuffer: Buffer, inputFormat: string): Promise<{ buffer: Buffer; format: string }> {
  // ASR 支持的格式: WAV, MP3, OGG OPUS, M4A
  const supportedFormats = ['wav', 'mp3', 'ogg', 'm4a', 'mpeg'];
  const normalizedFormat = inputFormat.toLowerCase().replace(/^audio\//, '');

  if (supportedFormats.some(f => normalizedFormat.includes(f))) {
    return { buffer: inputBuffer, format: normalizedFormat.includes('mp3') || normalizedFormat.includes('mpeg') ? 'mp3' : normalizedFormat };
  }

  // 需要转换（WebM 等格式）→ 使用 ffmpeg 转 MP3
  const tmpDir = '/tmp';
  const tmpId = `asr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = join(tmpDir, `${tmpId}_input.webm`);
  const outputPath = join(tmpDir, `${tmpId}_output.mp3`);

  try {
    await writeFile(inputPath, inputBuffer);
    await execFileAsync('ffmpeg', ['-i', inputPath, '-vn', '-ar', '16000', '-ac', '1', '-b:a', '128k', '-y', outputPath], {
      timeout: 120000, // 2分钟超时
    });
    const outputBuffer = await readFile(outputPath);
    console.log(`[ASR] 音频转换完成: ${normalizedFormat} → mp3, 大小=${inputBuffer.length}→${outputBuffer.length}`);
    return { buffer: outputBuffer, format: 'mp3' };
  } catch (convError) {
    console.error(`[ASR] 音频格式转换失败:`, convError instanceof Error ? convError.message : convError);
    // 转换失败，返回原始数据让 ASR 尝试处理
    return { buffer: inputBuffer, format: normalizedFormat };
  } finally {
    // 清理临时文件
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
  }
}

// 评分标准定义
const SCORE_LEVELS = [
  { score: 5, level: '专家级', description: '能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队' },
  { score: 4, level: '熟练级', description: '精通对应技术能力项，能独立负责核心模块交付，可指导初级员工' },
  { score: 3, level: '应用级', description: '熟练掌握对应技术能力项，能独立完成常规任务' },
  { score: 2, level: '了解级', description: '了解对应技术能力项的基础操作，能在指导下完成简单任务' },
  { score: 1, level: '未知', description: '对应技术能力项仅有基础认知，需要全程指导' },
];

// 获取评分等级描述
function getScoreDescription(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? `${level.level}(${level.description})` : '未知';
}

// 动态构建访谈问题清单
function buildQuestionsContext(questions: Array<{ category: string; question_order: number; title: string; question?: string }>): string {
  let context = '## 访谈问题清单\n\n';
  const categories: Record<string, typeof questions> = {};
  
  questions.forEach(q => {
    const cat = q.category || '未分类';
    if (!categories[cat]) categories[cat] = [];
    categories[cat].push(q);
  });

  Object.entries(categories).forEach(([category, qs]) => {
    context += `### ${category}\n`;
    qs.forEach(q => {
      context += `${q.question_order}. ${q.title} - ${q.question || q.title}\n`;
    });
    context += '\n';
  });

  return context;
}

// SSE helper: encode data
function sseData(data: object): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

/**
 * 用LLM分析ASR转写文本，推断每个能力项的评分
 * 返回 { questionId: score } 映射
 */
async function inferScoresFromTranscription(
  llmClient: LLMClient,
  transcription: string,
  questions: Array<{ id: string; category: string; question_order: number; title: string; question?: string }>,
  manualScores: Record<string, number>, // 已有的手动评分 { questionId: score }
  customHeaders: Record<string, string>,
): Promise<Record<string, number>> {
  // 只对没有手动评分的问题推断
  const unansweredQuestions = questions.filter(q => !manualScores[q.id] || manualScores[q.id] <= 0);
  if (unansweredQuestions.length === 0) {
    console.log('[ScoreInfer] 所有问题已有手动评分，无需推断');
    return {};
  }

  const questionList = unansweredQuestions.map(q => 
    `ID:${q.id} | ${q.category} - ${q.question_order}. ${q.title}`
  ).join('\n');

  const systemPrompt = `你是一位专业的企业人才评估顾问。你需要根据访谈录音的转写内容，为员工的能力项推断评分。

评分标准：
- 5分(专家级)：能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队
- 4分(熟练级)：精通对应技术能力项，能独立负责核心模块交付，可指导初级员工
- 3分(应用级)：熟练掌握对应技术能力项，能独立完成常规任务
- 2分(了解级)：了解对应技术能力项的基础操作，能在指导下完成简单任务
- 1分(未知)：对应技术能力项仅有基础认知，需要全程指导

推断规则：
1. 仔细分析转写文本中对每个能力项的描述
2. 如果提到了某个能力项的经验水平、项目经历、熟练程度，据此推断评分
3. 如果明确说"没有"、"不懂"、"完全不了解"，则给1分
4. 如果说"有了解"、"做过一些"，给2-3分
5. 如果说"比较资深"、"经验丰富"、"可以独立做"，给3-4分
6. 如果说"非常资深"、"可以带团队"、"方法论"，给4-5分
7. 如果转写内容中完全没有提到某个能力项，给0分（表示无法推断）

你必须严格按照以下JSON格式输出，不要输出任何其他内容：
{"scores": {"问题ID": 评分数字, ...}}`;

  const userPrompt = `以下是访谈录音的转写内容：

${transcription}

以下是需要推断评分的能力项（已排除已有手动评分的项）：
${questionList}

请根据转写内容为每个能力项推断评分。如果转写中完全没提到某个能力项，评分为0。只输出JSON。`;

  try {
    console.log(`[ScoreInfer] 开始推断${unansweredQuestions.length}项评分...`);
    
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 使用非流式调用获取完整结果
    let fullResponse = '';
    const stream = llmClient.stream(messages, {
      model: 'doubao-seed-2-0-pro-260215',
      temperature: 0.3, // 低温度，更确定性
    });

    for await (const chunk of stream) {
      if (chunk.content) {
        fullResponse += chunk.content.toString();
      }
    }

    console.log(`[ScoreInfer] LLM响应长度=${fullResponse.length}, 内容=${fullResponse.substring(0, 500)}`);

    // 解析JSON（可能包含markdown代码块）
    let jsonStr = fullResponse.trim();
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    }

    const parsed = JSON.parse(jsonStr);
    const scores: Record<string, number> = parsed.scores || parsed;

    // 过滤掉0分（无法推断）和无效值
    const validScores: Record<string, number> = {};
    for (const [qid, score] of Object.entries(scores)) {
      const numScore = Number(score);
      if (numScore >= 1 && numScore <= 5) {
        validScores[qid] = numScore;
      }
    }

    console.log(`[ScoreInfer] 推断完成: ${Object.keys(validScores).length}/${unansweredQuestions.length}项有有效评分`);
    return validScores;
  } catch (inferError) {
    console.error('[ScoreInfer] 评分推断失败:', inferError instanceof Error ? inferError.message : inferError);
    return {};
  }
}

// 生成访谈纪要 - SSE流式输出
export async function POST(request: NextRequest) {
  try {
    const { recordId, useAudio } = await request.json();

    if (!recordId || typeof recordId !== 'string') {
      return new Response(sseData({ type: 'error', error: '缺少recordId参数' }), {
        status: 400,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    // UUID 格式校验
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_REGEX.test(recordId)) {
      return new Response(sseData({ type: 'error', error: '非法的记录ID' }), {
        status: 400,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    const client = getSupabaseClient();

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

    // 获取所有问题（动态从数据库加载）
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

    // 构建访谈数据摘要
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

    // === ASR 转写录音 ===
    let audioTranscription = '';
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();

    // 收集所有可用的录音（完整录音 + 逐题录音）
    const audioEntries: Array<{ storagePath: string; label: string; format: string }> = [];

    // 1. 完整录音
    if (record.audio_zip_path) {
      audioEntries.push({ storagePath: record.audio_zip_path, label: '完整访谈录音', format: record.audio_zip_path.split('.').pop() || 'webm' });
    } else {
      console.log(`[ASR] 无完整录音路径(audio_zip_path为空)`);
    }

    // 2. 逐题录音
    if (audios && audios.length > 0) {
      console.log(`[ASR] 找到${audios.length}条逐题录音`);
      for (const audio of audios as Array<{ storage_path: string; question_id: string }>) {
        const matchedQuestion = questions.find((q: { id: string }) => q.id === audio.question_id);
        const label = matchedQuestion ? `问题${matchedQuestion.question_order}.${matchedQuestion.title}` : '录音';
        const format = audio.storage_path.split('.').pop() || 'webm';
        audioEntries.push({ storagePath: audio.storage_path, label, format });
      }
    } else {
      console.log(`[ASR] 无逐题录音`);
    }

    console.log(`[ASR] 共收集${audioEntries.length}条待转写录音`);

    // 逐个下载、转换、调用 ASR 转写
    if (audioEntries.length > 0) {
      const asrClient = new ASRClient(config, customHeaders);
      const transcriptionParts: string[] = [];

      for (const entry of audioEntries) {
        try {
          console.log(`[ASR] 开始处理: ${entry.label}, 格式=${entry.format}`);

          // 下载录音文件
          const { data: fileData, error: downloadError } = await client.storage
            .from('interview-audios')
            .download(entry.storagePath);

          if (downloadError || !fileData) {
            console.error(`[ASR] 下载录音失败 [${entry.label}]:`, downloadError?.message);
            continue;
          }

          // 将 Blob 转为 Buffer
          const arrayBuffer = await (fileData as Blob).arrayBuffer();
          let audioBuffer: Buffer = Buffer.from(arrayBuffer);
          console.log(`[ASR] 下载完成: ${entry.label}, 大小=${audioBuffer.length}字节`);

          // 格式转换（WebM → MP3）
          const converted = await convertToSupportedAudio(audioBuffer, entry.format);
          audioBuffer = converted.buffer;

          // 用 base64 方式发送给 ASR
          const base64Data = audioBuffer.toString('base64');
          console.log(`[ASR] 开始转写: ${entry.label}, base64长度=${base64Data.length}`);

          const result = await asrClient.recognize({
            uid: recordId,
            base64Data,
          });

          console.log(`[ASR] 转写完成: ${entry.label}, text长度=${result.text?.length || 0}, duration=${result.duration || 'N/A'}`);
          if (result.text?.trim()) {
            transcriptionParts.push(`【${entry.label}】\n${result.text.trim()}`);
          } else {
            console.warn(`[ASR] 转写结果为空: ${entry.label}`);
          }
        } catch (asrError) {
          console.error(`[ASR] 转写失败 [${entry.label}]:`, asrError instanceof Error ? asrError.message : asrError);
          // 转写失败不影响后续流程，跳过该段
        }
      }

      if (transcriptionParts.length > 0) {
        audioTranscription = `\n## 访谈录音转写内容\n\n以下是根据访谈录音自动转写的文字内容：\n\n${transcriptionParts.join('\n\n')}\n`;
        console.log(`[ASR] 总转写内容长度=${audioTranscription.length}`);
      } else {
        console.warn(`[ASR] 所有录音转写均为空或失败`);
      }
    }

    // === 收集手动评分 ===
    const manualScores: Record<string, number> = {};
    questions.forEach((q: { id: string }) => {
      const answer = (answers[q.id] || {}) as Record<string, unknown>;
      const score = (answer.rating || answer.score || 0) as number;
      if (score > 0) {
        manualScores[q.id] = score;
      }
    });
    console.log(`[ScoreInfer] 手动评分项: ${Object.keys(manualScores).length}/${questions.length}`);

    // === ASR转写后推断评分 ===
    let aiInferredScores: Record<string, number> = {};
    let hasInferredScores = false;
    
    if (audioTranscription && Object.keys(manualScores).length < questions.length) {
      const llmClientForInfer = new LLMClient(config, customHeaders);
      aiInferredScores = await inferScoresFromTranscription(
        llmClientForInfer,
        audioTranscription,
        questions,
        manualScores,
        customHeaders,
      );
      hasInferredScores = Object.keys(aiInferredScores).length > 0;
    }

    // === 合并评分：手动评分优先，AI推断评分补充 ===
    const mergedScores: Record<string, number> = { ...aiInferredScores, ...manualScores };
    // mergedScores 中手动评分覆盖AI推断评分（因为...manualScores在后面）

    // === 构建能力评估表格 ===
    let manualRatingCount = 0;
    let aiInferredCount = 0;
    let totalQuestionCount = 0;

    let scoreSection = `# 员工能力评估打分表

**员工姓名**: ${record.employee_name}
**部门**: ${record.department}
**职位**: ${record.position}
**访谈日期**: ${record.interview_date}

## 能力评分汇总

| 能力维度 | 评分 | 等级说明 |
|---------|------|----------|
`;

    // 按分类汇总评分（使用合并后的评分）
    Object.entries(categories).forEach(([category, data]) => {
      const scores = data.questions
        .map(({ q }) => mergedScores[q.id] || 0)
        .filter((s) => s > 0);
      
      if (scores.length > 0) {
        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
        const avgScoreRounded = Math.round(avgScore * 10) / 10;
        scoreSection += `| ${category} | ${avgScoreRounded} | ${getScoreDescription(Math.round(avgScore))} |\n`;
      }
    });

    scoreSection += `
## 详细评分

| 序号 | 问题 | 评分 | 等级 | 来源 |
|------|------|------|------|------|
`;

    questions.forEach((q: { id: string; question_order: number; title: string }) => {
      totalQuestionCount++;
      const manualScore = manualScores[q.id] || 0;
      const aiScore = aiInferredScores[q.id] || 0;
      const finalScore = mergedScores[q.id] || 0;

      if (manualScore > 0) manualRatingCount++;
      else if (aiScore > 0) aiInferredCount++;

      const sourceLabel = manualScore > 0 ? '手动' : (aiScore > 0 ? 'AI推断' : '-');
      scoreSection += `| ${q.question_order} | ${q.title} | ${finalScore > 0 ? finalScore : '-'} | ${finalScore > 0 ? getScoreDescription(finalScore) : '-'} | ${sourceLabel} |\n`;
    });

    // 添加评分来源备注
    const unscoredCount = totalQuestionCount - manualRatingCount - aiInferredCount;
    scoreSection += `\n---\n\n> **备注**: 共${totalQuestionCount}项能力评估，其中${manualRatingCount}项由访谈人手动评分，${aiInferredCount}项由AI根据录音转写内容推断评分，${unscoredCount}项未评分（显示为"-"）。AI推断评分仅供参考，建议访谈人核实确认。\n`;

    // 动态构建问题清单
    const questionsContext = buildQuestionsContext(questions);

    // 构建回答摘要（使用合并后的评分）
    let answersSummary = '';
    Object.entries(categories).forEach(([category, data]) => {
      answersSummary += `\n### ${category}\n`;
      data.questions.forEach(({ q, answer }) => {
        const knowledgeExp = (answer.knowledgeExperience || answer.answerText || answer.description || '') as string;
        const rating = mergedScores[q.id] || 0;
        const isManualRating = manualScores[q.id] > 0;
        if (knowledgeExp || rating > 0) {
          answersSummary += `\n**${q.question_order}. ${q.title}**\n`;
          if (rating > 0) {
            answersSummary += `- 评分: ${rating}分 - ${getScoreDescription(rating)}${!isManualRating && aiInferredScores[q.id] > 0 ? '（AI推断）' : ''}\n`;
          }
          if (knowledgeExp) {
            answersSummary += `- 描述: ${knowledgeExp}\n`;
          }
        }
      });
    });

    // 使用LLM生成更专业的访谈纪要（流式）
    const llmClient = new LLMClient(config, customHeaders);

    const systemPrompt = `你是一位专业的企业人才评估顾问，负责根据员工访谈记录生成专业的访谈纪要。请严格按照以下要求：

1. 深入分析访谈内容，提炼员工的核心能力和专业水平
2. 识别员工的优势领域和改进空间
3. 基于评分标准给出客观评价
4. 生成结构清晰、专业规范的访谈纪要
5. 访谈纪要应包含：
   - 员工基本信息
   - 核心能力评估（按技术能力维度分类）
   - 各维度的详细分析（结合访谈中的具体事例和描述）
   - 优势与亮点
   - 待提升领域
   - 发展建议
6. 【重要优先级规则】当同时存在"员工访谈回答摘要"和"录音转写内容"时，必须以员工访谈回答摘要中的内容为准（包括手动输入的描述和评分），录音转写内容仅作为补充参考细节，不得覆盖用户手动输入的任何信息
7. 评分已在"能力评估打分表"中给出（包含手动评分和AI推断评分），纪要中的评分分析必须与打分表保持一致
8. 纪要应详实完整，每个能力维度都应有具体的分析和评价，尤其是有AI推断评分的维度，要结合录音转写内容给出详细分析

请直接输出Markdown格式的访谈纪要，不要包含任何解释性文字。`;

    const userPrompt = `请根据以下员工访谈数据生成专业的访谈纪要。

【优先级说明】下方的"员工访谈回答摘要"是用户手动输入的内容（包括评分和描述），"录音转写内容"是AI自动识别的语音文字。当两者存在冲突时，必须以员工访谈回答摘要为准，录音转写仅作为补充参考。

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}
- 访谈日期：${record.interview_date}
${record.interviewer ? `- 访谈人：${record.interviewer}` : ''}

访谈问题清单：
${questionsContext}

【用户手动输入】员工访谈回答摘要（优先级最高，以此为准）：
${answersSummary}
${audioTranscription ? `\n【AI自动识别】录音转写内容（仅供补充参考，不得覆盖用户手动输入的内容）：\n${audioTranscription}` : ''}
评分汇总（包含手动评分和AI推断评分，纪要中的评分分析必须与此保持一致）：
${scoreSection}

请基于以上信息，生成一份详实完整的访谈纪要。${audioTranscription ? '注意：录音转写内容仅作为补充参考，纪要中的评分和分析必须以用户手动输入的内容和评分为准。AI推断的评分项需要结合录音转写内容给出详细分析。' : '请结合已有信息尽可能详实地分析。'}`;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 创建SSE流 — 所有数据准备（ASR转写、评分推断、prompt构建）已在流外完成
    const encoder = new TextEncoder();
    let generatedSummary = '';
    let controllerClosed = false;

    const stream = new ReadableStream({
      async start(controller) {
        // 安全封装 enqueue，防止 controller 已关闭时报错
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
            try {
              controller.close();
            } catch {
              // already closed
            }
            controllerClosed = true;
          }
        };

        try {
          const llmStream = llmClient.stream(messages, {
            model: 'doubao-seed-2-0-pro-260215',
            temperature: 0.7,
          });

          for await (const chunk of llmStream) {
            if (chunk.content) {
              const text = chunk.content.toString();
              generatedSummary += text;
              safeEnqueue(encoder.encode(sseData({ type: 'summary_chunk', content: text })));
            }
            // 如果客户端已断开，提前退出
            if (controllerClosed) break;
          }

          // 发送打分表
          safeEnqueue(encoder.encode(sseData({ type: 'score_table', content: scoreSection })));

          // 保存生成的纪要到数据库
          const finalSummary = generatedSummary || answersSummary;
          const { error: updateError } = await client
            .from('interview_records')
            .update({
              summary_md: finalSummary,
              score_table_md: scoreSection,
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          if (updateError) {
            console.error('[Generate] 保存纪要失败:', updateError.message);
          }

          // 发送完成信号
          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: finalSummary,
            scoreTableMd: scoreSection,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

          safeClose();
        } catch (llmError) {
          console.error('[Generate] LLM生成失败:', llmError instanceof Error ? llmError.message : llmError);

          // 降级：用已收集的内容 + 手动回答生成纪要
          generatedSummary = generatedSummary || `# 员工访谈纪要

**员工姓名**: ${record.employee_name}
**部门**: ${record.department}
**职位**: ${record.position}
**访谈日期**: ${record.interview_date}
${record.interviewer ? `**访谈人**: ${record.interviewer}` : ''}

---

## 访谈内容

${answersSummary}
${audioTranscription ? `\n---\n## 录音转写内容\n\n${audioTranscription}\n` : ''}

---

## 能力评估

详见下方能力评估打分表。
`;

          // 保存降级纪要
          await client
            .from('interview_records')
            .update({
              summary_md: generatedSummary,
              score_table_md: scoreSection,
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          safeEnqueue(encoder.encode(sseData({ type: 'summary_chunk', content: generatedSummary })));
          safeEnqueue(encoder.encode(sseData({ type: 'score_table', content: scoreSection })));
          safeEnqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: generatedSummary,
            scoreTableMd: scoreSection,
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
