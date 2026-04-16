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

// 访谈问题清单（用于LLM分析）
const QUESTIONS_CONTEXT = `
## 访谈问题清单

### 工作背景与职责
1. 当前主要职责 - 请描述您当前的主要职责。
2. 参与过的重点项目（近2年）- 请介绍您近2年参与过的重点项目。

### 规划设计咨询能力
3. 战略规划咨询 - 请介绍您在战略规划咨询方面的经验和能力。
4. AI导入咨询 - 请介绍您在AI导入咨询方面的经验和能力。
5. 数据治理咨询 - 请介绍您在数据治理咨询方面的经验和能力。
6. 基础架构咨询 - 请介绍您在基础架构咨询方面的经验和能力。
7. 项目全过程咨询 - 请介绍您在项目全过程咨询方面的经验和能力。
8. 项目监理 - 请介绍您在项目监理方面的经验和能力。
9. 评估认证 - 请介绍您在评估认证方面的经验和能力。

### 技术能力-基础设施类
10. 计算与存储设施（优先级：高）
11. 网络与连接设施（优先级：中）
12. 安全与治理（优先级：低）

### 技术能力-数据管理类
13. 数据治理（优先级：高）
14. 数据资产化（优先级：中）
15. 数据架构
16. 数据开发
17. 数据质量管理
18. 数据分析
19. 数据安全

### 技术能力-应用系统类
20. 应用系统开发（优先级：高）
21. 业务系统建设（优先级：高）
22. 数据中台（优先级：中）
23. 微服务架构
24. GIS应用
25. CIM应用
26. 移动应用

### 技术能力-人工智能类
27. AI技术基础（优先级：高）
28. AI行业应用（优先级：中）
29. AI项目管理

### 技术能力-应用交付类
30. 需求分析（优先级：高）
31. 方案设计（优先级：高）
32. 系统测试
33. 实施交付（优先级：中）
34. 运维支持
35. 持续交付

### 发展意愿与培训需求
36. 希望强化的能力
37. 希望拓展的新能力
38. 培训意愿

### 其他建议
39. 其他建议
`;

// 生成访谈纪要
export async function POST(request: NextRequest) {
  try {
    const { recordId, useAudio } = await request.json();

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

    // 获取录音列表
    const { data: audios, error: audiosError } = await client
      .from('interview_audios')
      .select('*')
      .eq('record_id', recordId);

    if (audiosError) throw new Error(`查询录音失败: ${audiosError.message}`);

    // 构建访谈数据摘要
    const answers = record.answers || {};
    
    // 按分类组织问题和回答
    const categories: Record<string, { questions: Array<{q: typeof questions[0], answer: typeof answers[string]}> }> = {};
    
    questions.forEach((q) => {
      if (!categories[q.category]) {
        categories[q.category] = { questions: [] };
      }
      const answer = answers[q.id] || {};
      categories[q.category].questions.push({ q, answer });
    });

    // 构建能力评估表格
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
        .map(({ answer }) => answer.rating || answer.score)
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
      const answer = answers[q.id] || {};
      const score = answer.rating || answer.score || 0;
      const priorityTag = q.has_priority ? ` [${q.priority || ''}]` : '';
      scoreSection += `| ${q.question_order} | ${q.title}${priorityTag} | ${score > 0 ? score : '-'} | ${score > 0 ? getScoreDescription(score) : '-'} |\n`;
    });

    // 使用LLM生成更专业的访谈纪要
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const llmClient = new LLMClient(config, customHeaders);

    // 构建回答摘要
    let answersSummary = '';
    Object.entries(categories).forEach(([category, data]) => {
      answersSummary += `\n### ${category}\n`;
      data.questions.forEach(({ q, answer }) => {
        const knowledgeExp = answer.knowledgeExperience || answer.answerText || answer.description || '';
        const rating = answer.rating || answer.score || 0;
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

    const userPrompt = useAudio && audios && audios.length > 0
      ? `请根据以下员工访谈录音和记录分析，生成专业的访谈纪要。

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}
- 访谈日期：${record.interview_date}

访谈录音数量：${audios.length}个
访谈问题清单：
${QUESTIONS_CONTEXT}

员工访谈回答摘要：
${answersSummary}

评分汇总：
${scoreSection}

请基于以上信息，生成一份完整的访谈纪要。如果录音包含更多细节信息，请结合录音内容进行综合分析。`
      : `请根据以下员工访谈记录生成专业的访谈纪要：

员工信息：
- 姓名：${record.employee_name}
- 部门：${record.department}
- 职位：${record.position}
- 访谈日期：${record.interview_date}

访谈问题清单：
${QUESTIONS_CONTEXT}

员工访谈回答摘要：
${answersSummary}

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
      // 生成简单的原始纪要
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
