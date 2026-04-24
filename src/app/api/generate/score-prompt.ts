/**
 * 打分表生成共享模块
 * 统一 generate 和 update-score 的打分 prompt 逻辑，确保一致
 */

// 评分等级定义
export const SCORE_LEVELS = [
  { score: 5, level: '资深', description: '领导过多个大型项目，能够输出方法论' },
  { score: 4, level: '专家', description: '领导过大型项目，能指导初级员工' },
  { score: 3, level: '应用', description: '领导过1-2个项目' },
  { score: 2, level: '参与', description: '在指导下参与过相关项目' },
  { score: 1, level: '了解', description: '对该能力项有基础认知' },
];

export function getScoreDescription(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? `${level.level}(${level.description})` : '了解';
}

// 打分表 system prompt（两个路由共用）
export const SCORE_SYSTEM_PROMPT = `你是一位专业的企业人才评估顾问。你需要根据访谈纪要和补充信息为员工的每个能力项评分。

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

输出格式要求：严格输出Markdown表格，仅包含需要评分的能力项，包含以下列：序号、能力维度、能力项、评分、等级、评分依据（简要说明为什么给这个分，需体现对应能力类型的侧重点，技术类能力必须区分技术实现经验与方案编制经验）

最后附上备注说明评分来源。`;

/**
 * 构建仅含可评分问题的清单文本
 * 过滤掉 has_rating=false 的问题（如"工作背景与职责"、"其他"类）
 */
export function buildScorableQuestionsList(
  questions: Array<{ category: string; question_order: number; title: string; has_rating?: boolean }>
): string {
  const scorableQuestions = questions.filter(q => q.has_rating !== false);
  const catGroups: Record<string, typeof scorableQuestions> = {};
  scorableQuestions.forEach(q => {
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
 * 构建打分表 user prompt
 * @param record 员工记录
 * @param scorableQuestionsList 仅含可评分问题的清单文本
 * @param summaryText 访谈纪要内容
 * @param additionalInfo 补充信息
 * @param hasManualContent 是否有手动输入内容
 * @param manualAnswersSummary 手动输入的回答摘要
 */
export function buildScoreUserPrompt(params: {
  employeeName: string;
  department: string;
  position: string;
  scorableQuestionsList: string;
  summaryText: string;
  additionalInfo: string;
  hasManualContent: boolean;
  manualAnswersSummary: string;
}): string {
  const { employeeName, department, position, scorableQuestionsList, summaryText, additionalInfo, hasManualContent, manualAnswersSummary } = params;

  return `请根据以下访谈纪要和补充信息，为员工的每个能力项评分。

员工信息：
- 姓名：${employeeName}
- 部门：${department}
- 职位：${position}

能力评估问题清单：
${scorableQuestionsList}

访谈纪要：
${summaryText}

${additionalInfo ? `\n【补充信息】（由访谈人员提供的额外信息，与纪要同等重要）：\n${additionalInfo}\n` : ''}
${hasManualContent ? `\n注意：以下为用户手动输入的评分，必须优先尊重：\n${manualAnswersSummary}` : ''}

请为每个能力项给出评分，并简要说明评分依据。如果纪要和补充信息中都没有提及某个能力项，评分给0分，评分依据写"未涉及"。`;
}

/**
 * 从打分表 Markdown 中解析评分，回写到 answers
 * 仅回写 has_rating=true 的题目
 */
export function parseScoreTableToAnswers(
  scoreTableMd: string,
  questions: Array<{ id: string; title: string; has_rating?: boolean }>,
  existingAnswers: Record<string, unknown>
): Record<string, unknown> {
  const updatedAnswers = { ...existingAnswers };
  const scorableQuestions = questions.filter(q => q.has_rating !== false);

  const scoreLines = scoreTableMd.split('\n');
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
        const matchedQ = scorableQuestions.find(q => q.title === title);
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
  return updatedAnswers;
}
