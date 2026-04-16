import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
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

// 生成访谈纪要
export async function POST(request: NextRequest) {
  try {
    const { recordId } = await request.json();

    if (!recordId) {
      return NextResponse.json({ success: false, error: '缺少recordId参数' }, { status: 400 });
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
      return NextResponse.json({ success: false, error: '访谈记录不存在' }, { status: 404 });
    }

    // 获取所有问题
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('*')
      .order('category_order', { ascending: true })
      .order('question_order', { ascending: true });

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);

    // 获取录音列表（预留用于未来扩展）
    const { error: audiosError } = await client
      .from('interview_audios')
      .select('*')
      .eq('record_id', recordId);

    if (audiosError) throw new Error(`查询录音失败: ${audiosError.message}`);

    // 构建访谈数据摘要
    const answers = record.answers || {};
    let interviewSummary = `# 员工访谈纪要\n\n`;
    interviewSummary += `**员工姓名**: ${record.employee_name}\n`;
    interviewSummary += `**部门**: ${record.department}\n`;
    interviewSummary += `**职位**: ${record.position}\n`;
    interviewSummary += `**访谈日期**: ${record.interview_date}\n`;
    if (record.interviewer) {
      interviewSummary += `**访谈人**: ${record.interviewer}\n`;
    }
    interviewSummary += `\n---\n\n`;

    // 按分类组织问题和回答
    const categories: Record<string, { questions: Array<{q: typeof questions[0], answer: typeof answers[string]}> }> = {};
    
    questions.forEach((q) => {
      if (!categories[q.category]) {
        categories[q.category] = { questions: [] };
      }
      const answer = answers[q.id] || {};
      categories[q.category].questions.push({ q, answer });
    });

    // 构建访谈内容
    let contentSection = '## 访谈内容\n\n';
    
    Object.entries(categories).forEach(([category, data]) => {
      contentSection += `### ${category}\n\n`;
      data.questions.forEach(({ q, answer }) => {
        contentSection += `#### ${q.question_order}. ${q.title}\n\n`;
        if (q.concept) {
          contentSection += `**相关概念**: ${q.concept}\n\n`;
        }
        if (answer.answerText) {
          contentSection += `**回答**: ${answer.answerText}\n\n`;
        }
        if (answer.score && answer.score > 0) {
          contentSection += `**评分**: ${answer.score}分 - ${getScoreDescription(answer.score)}\n\n`;
        }
        if (answer.description) {
          contentSection += `**知识及经验描述**: ${answer.description}\n\n`;
        }
        if (answer.audioFile) {
          contentSection += `**录音文件**: ${answer.audioFile}\n\n`;
        }
        contentSection += `---\n\n`;
      });
    });

    interviewSummary += contentSection;

    // 构建能力评估表格
    let scoreSection = '# 员工能力评估打分表\n\n';
    scoreSection += `**员工姓名**: ${record.employee_name}\n`;
    scoreSection += `**部门**: ${record.department}\n`;
    scoreSection += `**职位**: ${record.position}\n`;
    scoreSection += `**访谈日期**: ${record.interview_date}\n\n`;
    scoreSection += '## 能力评分汇总\n\n';
    scoreSection += '| 能力维度 | 评分 | 等级说明 |\n';
    scoreSection += '|---------|------|----------|\n';

    // 按分类汇总评分
    Object.entries(categories).forEach(([category, data]) => {
      const scores = data.questions
        .map(({ answer }) => answer.score)
        .filter((s) => s && s > 0);
      
      if (scores.length > 0) {
        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
        const avgScoreRounded = Math.round(avgScore * 10) / 10;
        scoreSection += `| ${category} | ${avgScoreRounded} | ${getScoreDescription(Math.round(avgScore))} |\n`;
      }
    });

    scoreSection += '\n## 详细评分\n\n';
    scoreSection += '| 序号 | 问题 | 评分 | 等级 |\n';
    scoreSection += '|------|------|------|------|\n';

    questions.forEach((q) => {
      const answer = answers[q.id] || {};
      const score = answer.score || 0;
      scoreSection += `| ${q.question_order} | ${q.title} | ${score > 0 ? score : '-'} | ${score > 0 ? getScoreDescription(score) : '-'} |\n`;
    });

    // 使用LLM生成更专业的访谈纪要
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);

    const systemPrompt = `你是一位专业的企业人才评估顾问，负责根据员工访谈记录生成专业的访谈纪要。请严格按照以下要求：

1. 分析访谈内容，提炼员工的核心能力和专业水平
2. 识别员工的优势领域和改进空间
3. 基于评分标准给出客观评价
4. 生成结构清晰、专业规范的访谈纪要
5. 访谈纪要应包含：
   - 员工基本信息
   - 核心能力评估（按技术能力维度分类）
   - 优势与亮点
   - 待提升领域
   - 发展建议

请直接输出Markdown格式的访谈纪要，不要包含任何解释性文字。`;

    const userPrompt = `请根据以下员工访谈记录生成专业的访谈纪要：

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}
- 访谈日期：${record.interview_date}

访谈内容：
${contentSection}

评分汇总：
${scoreSection}

请生成一份完整的访谈纪要，突出员工的技术能力水平、专业经验和未来发展方向。`;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    let generatedSummary = '';
    
    try {
      const stream = llmClient.stream(messages, {
        model: 'doubao-seed-2-0-lite-260215',
        temperature: 0.7,
      });

      for await (const chunk of stream) {
        if (chunk.content) {
          generatedSummary += chunk.content.toString();
        }
      }
    } catch (llmError) {
      console.warn('LLM生成失败，使用原始纪要:', llmError);
      generatedSummary = interviewSummary;
    }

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

    if (updateError) throw new Error(`保存纪要失败: ${updateError.message}`);

    return NextResponse.json({
      success: true,
      data: {
        summaryMd: generatedSummary,
        scoreTableMd: scoreSection,
        fileName: `${record.employee_name}_${record.interview_date}_访谈纪要.md`,
        scoreFileName: `${record.employee_name}_${record.interview_date}_能力打分表.md`,
      },
    });
  } catch (error) {
    console.error('生成访谈纪要失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
