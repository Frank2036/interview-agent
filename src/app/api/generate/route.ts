import { NextRequest } from 'next/server';
import { LLMClient, ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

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

    // 构建能力评估表格
    // 统计用户手动评分的数量，用于备注
    let manualRatingCount = 0;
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

    // 按分类汇总评分
    Object.entries(categories).forEach(([category, data]) => {
      const scores = data.questions
        .map(({ answer }) => (answer.rating || answer.score) as number)
        .filter((s) => s && s > 0);
      
      if (scores.length > 0) {
        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
        const avgScoreRounded = Math.round(avgScore * 10) / 10;
        scoreSection += `| ${category} | ${avgScoreRounded} | ${getScoreDescription(Math.round(avgScore))} |\n`;
      }
    });

    scoreSection += `
## 详细评分

| 序号 | 问题 | 评分 | 等级 |
|------|------|------|------|
`;

    questions.forEach((q) => {
      totalQuestionCount++;
      const answer = (answers[q.id] || {}) as Record<string, unknown>;
      const score = (answer.rating || answer.score || 0) as number;
      if (score > 0) manualRatingCount++;
      scoreSection += `| ${q.question_order} | ${q.title} | ${score > 0 ? score : '-'} | ${score > 0 ? getScoreDescription(score) : '-'} |\n`;
    });

    // 添加评分来源备注
    if (manualRatingCount < totalQuestionCount) {
      scoreSection += `\n---\n\n> **备注**: 共${totalQuestionCount}项能力评估，其中${manualRatingCount}项由访谈人手动评分，${totalQuestionCount - manualRatingCount}项未评分（显示为"-"）。未评分项可在编辑时补充。\n`;
    } else {
      scoreSection += `\n---\n\n> **备注**: 所有${totalQuestionCount}项能力评估均由访谈人手动评分。\n`;
    }

    // 动态构建问题清单
    const questionsContext = buildQuestionsContext(questions);

    // 构建回答摘要
    let answersSummary = '';
    Object.entries(categories).forEach(([category, data]) => {
      answersSummary += `\n### ${category}\n`;
      data.questions.forEach(({ q, answer }) => {
        const knowledgeExp = (answer.knowledgeExperience || answer.answerText || answer.description || '') as string;
        const rating = (answer.rating || answer.score || 0) as number;
        if (knowledgeExp || rating > 0) {
          answersSummary += `\n**${q.question_order}. ${q.title}**\n`;
          if (rating > 0) {
            answersSummary += `- 评分: ${rating}分 - ${getScoreDescription(rating)}\n`;
          }
          if (knowledgeExp) {
            answersSummary += `- 描述: ${knowledgeExp}\n`;
          }
        }
      });
    });

    // === ASR 转写录音 ===
    let audioTranscription = '';
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();

    // 收集所有可用的录音 URL（完整录音 + 逐题录音）
    // 注意：必须使用 createSignedUrl 生成带签名的 URL，因为 ASR 服务需要能公开访问
    const audioUrls: Array<{ url: string; label: string }> = [];

    // 1. 完整录音
    if (record.audio_zip_path) {
      try {
        const { data: signData, error: signError } = await client.storage
          .from('interview-audios')
          .createSignedUrl(record.audio_zip_path, 3600); // 1小时有效期
        if (signError) {
          console.error(`[ASR] 生成完整录音签名URL失败:`, signError.message);
        } else if (signData?.signedUrl) {
          audioUrls.push({ url: signData.signedUrl, label: '完整访谈录音' });
          console.log(`[ASR] 完整录音签名URL已生成, 长度=${signData.signedUrl.length}`);
        }
      } catch (e) {
        console.error(`[ASR] 生成完整录音签名URL异常:`, e);
      }
    } else {
      console.log(`[ASR] 无完整录音路径(audio_zip_path为空)`);
    }

    // 2. 逐题录音
    if (audios && audios.length > 0) {
      console.log(`[ASR] 找到${audios.length}条逐题录音`);
      for (const audio of audios as Array<{ storage_path: string; question_id: string }>) {
        try {
          const { data: signData, error: signError } = await client.storage
            .from('interview-audios')
            .createSignedUrl(audio.storage_path, 3600);
          if (signError) {
            console.error(`[ASR] 生成逐题录音签名URL失败 [${audio.question_id}]:`, signError.message);
            continue;
          }
          if (signData?.signedUrl) {
            const matchedQuestion = questions.find((q: { id: string }) => q.id === audio.question_id);
            const label = matchedQuestion ? `问题${matchedQuestion.question_order}.${matchedQuestion.title}` : '录音';
            audioUrls.push({ url: signData.signedUrl, label });
          }
        } catch (e) {
          console.error(`[ASR] 生成逐题录音签名URL异常:`, e);
        }
      }
    } else {
      console.log(`[ASR] 无逐题录音`);
    }

    console.log(`[ASR] 共收集${audioUrls.length}个可转写的录音URL`);

    // 逐个调用 ASR 转写
    if (audioUrls.length > 0) {
      const asrClient = new ASRClient(config, customHeaders);
      const transcriptionParts: string[] = [];

      for (const audio of audioUrls) {
        try {
          console.log(`[ASR] 开始转写: ${audio.label}`);
          const result = await asrClient.recognize({
            uid: recordId,
            url: audio.url,
          });
          console.log(`[ASR] 转写完成: ${audio.label}, text长度=${result.text?.length || 0}, duration=${result.duration || 'N/A'}`);
          if (result.text?.trim()) {
            transcriptionParts.push(`【${audio.label}】\n${result.text.trim()}`);
          } else {
            console.warn(`[ASR] 转写结果为空: ${audio.label}`);
          }
        } catch (asrError) {
          console.error(`[ASR] 转写失败 [${audio.label}]:`, asrError instanceof Error ? asrError.message : asrError);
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
7. 如果员工访谈回答摘要中已有评分，纪要中的评分分析必须与此保持一致
8. 纪要应详实完整，每个能力维度都应有具体的分析和评价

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
评分汇总（用户手动评分，必须以此为准确依据）：
${scoreSection}

请基于以上信息，生成一份详实完整的访谈纪要。${audioTranscription ? '注意：录音转写内容仅作为补充参考，纪要中的评分和分析必须以用户手动输入的内容和评分为准。' : '请结合已有信息尽可能详实地分析。'}`;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    // 创建SSE流
    const encoder = new TextEncoder();
    let generatedSummary = '';

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const llmStream = llmClient.stream(messages, {
            model: 'doubao-seed-2-0-pro-260215',
            temperature: 0.7,
          });

          for await (const chunk of llmStream) {
            if (chunk.content) {
              const text = chunk.content.toString();
              generatedSummary += text;
              controller.enqueue(encoder.encode(sseData({ type: 'summary_chunk', content: text })));
            }
          }

          // 发送打分表
          controller.enqueue(encoder.encode(sseData({ type: 'score_table', content: scoreSection })));

          // 保存生成的纪要到数据库
          const { error: updateError } = await client
            .from('interview_records')
            .update({
              summary_md: generatedSummary,
              score_table_md: scoreSection,
              status: 'completed',
              updated_at: new Date().toISOString(),
            })
            .eq('id', recordId);

          if (updateError) {
            console.error('保存纪要失败:', updateError.message);
          }

          // 发送完成信号
          controller.enqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: generatedSummary,
            scoreTableMd: scoreSection,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

          controller.close();
        } catch (llmError) {
          console.warn('LLM生成失败，使用原始纪要:', llmError);
          
          // 降级：生成简单的原始纪要
          generatedSummary = `# 员工访谈纪要

**员工姓名**: ${record.employee_name}
**部门**: ${record.department}
**职位**: ${record.position}
**访谈日期**: ${record.interview_date}
${record.interviewer ? `**访谈人**: ${record.interviewer}` : ''}

---

## 访谈内容

${answersSummary}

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

          controller.enqueue(encoder.encode(sseData({ type: 'summary_chunk', content: generatedSummary })));
          controller.enqueue(encoder.encode(sseData({ type: 'score_table', content: scoreSection })));
          controller.enqueue(encoder.encode(sseData({
            type: 'complete',
            summaryMd: generatedSummary,
            scoreTableMd: scoreSection,
            fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
            scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
          })));

          controller.close();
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
