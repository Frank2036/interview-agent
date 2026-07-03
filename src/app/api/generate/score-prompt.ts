/**
 * 打分表 & 纪要生成共享模块
 * 统一 generate 和 update-score 的 prompt 逻辑，确保一致
 */

// 评分等级定义
export const SCORE_LEVELS = [
  { score: 5, level: '资深', description: '作为负责人领导过多个大型项目，输出方法论' },
  { score: 4, level: '专家', description: '作为负责人领导过中大型项目，能指导他人' },
  { score: 3, level: '应用', description: '能独立负责该领域常规任务，有独立交付成果' },
  { score: 2, level: '参与', description: '在指导下参与过相关项目，承担执行工作' },
  { score: 1, level: '了解', description: '对该能力项有基础认知' },
];

export function getScoreDescription(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? `${level.level}(${level.description})` : '了解';
}

// 打分表 system prompt（两个路由共用）
export const SCORE_SYSTEM_PROMPT = `你是一位专业的企业人才评估顾问。你需要根据访谈纪要和补充信息为员工的每个能力项评分。

评分标准（严格对照，不可放宽，宁低勿高）：
- 5分(资深)：作为项目负责人/技术负责人领导过多个大型项目（千万级/20人以上/周期≥1年），能够输出可复用的方法论，在公司内有技术影响力
- 4分(专家)：作为项目负责人/技术负责人独立领导过至少1个中型及以上项目（百万级/10人以上/周期≥6个月），能够指导初级员工完成工作，是团队的核心骨干
- 3分(应用)：能独立负责该能力领域的常规工作任务，有独立交付成果（非参与、非配合），如独立负责过某个模块/子系统/小型项目
- 2分(参与)：在他人指导或安排下参与过相关项目，承担部分具体执行工作（如编写部分文档、协助测试、配合实施），但无法独立负责该领域工作
- 1分(了解)：对该能力项有基础认知（如听过培训、看过相关资料、接触过概念），无实际项目经验
- 0分：纪要和补充信息中完全没有提及，无法判断

🔴 角色级别判定核心规则（极其重要，违反将导致评分严重失真）：
"领导/负责" vs "参与/配合"是评分的核心分界线：
- "领导/负责" = 对该项目/模块的最终交付结果负责，有决策权，统筹安排他人工作（项目经理、技术负责人、模块负责人等角色）
- "参与/配合" = 接受他人安排完成具体任务，不对最终结果负主要责任（配合实施、协助开发、参与讨论、编写部分材料等）
⚠️ 以下表述一律属于"参与"而非"领导/负责"，最高评2分（参与），绝不可评3分及以上：
  · "参与了XX项目"、"配合XX项目"、"协助XX工作"、"支持XX项目"
  · 在项目中担任被管理角色（如普通开发人员、实施人员、测试人员）
  · 仅负责某个局部任务（如编写某个功能、整理文档、参与测试）
  · 售前支持、标书制作、方案编制、项目投标等支持性工作
  · 在别人的指导下完成工作

⚠️ 评分注意事项（严格执行）：
- 🔴 核心原则：无明确证据不给分，有证据从严给分。评分必须基于纪要中的具体角色描述，不能因为"参与过大型项目"就推断其能力强——在大型项目中做普通参与角色，与领导大型项目是完全不同的能力水平
- 补充信息是对访谈纪要的重要补充，可能包含纪要中未涵盖的能力项信息，应与纪要内容同等重视
- 3分的关键门槛是"独立负责/独立交付"，仅参与过项目但由他人主导不应给3分
- 4分的关键门槛是"作为负责人领导项目"，仅参与项目（哪怕项目很大）但不是负责人角色，不应给4分。监理类岗位特别注意：如果是"参与监理项目"而非"担任监理项目负责人/总监"，最高2分
- 5分需要"输出方法论并赋能团队"且"作为负责人领导过多个大型项目"，缺少任一条件最多给4分
- 如果纪要表述模糊（如只说"做过XX"未说角色），默认按2分（参与）处理，不可往高分猜
- 0分仅适用于完全未提及的能力项，有提到但不构成经验的给1分

能力类型评分侧重点（根据能力维度调整"独立完成"的含义）：
- 咨询类能力（规划设计咨询）：侧重方法论输出、客户沟通、行业洞察、方案交付质量。"独立完成"指能独立输出咨询方案并获得客户认可
- 技术类能力（技术服务）：侧重技术实现和技术管理能力，包括系统开发、架构设计、技术选型、代码编写、系统部署、集成调试、故障排查等。"独立完成"指能独立完成技术交付工作（系统开发/部署/调试等），而非仅完成方案编制。⚠️注意：如果员工参与过项目详设并能指导技术人员完成编码实现等工作，这也属于技术实现经验，应纳入评分考量
- 行业方案类能力（技术服务-行业方案）：属于技术类，侧重技术实现，但因行业方案涉及面广，需同时考量对行业业务的理解深度。评分时必须同时满足技术实现和业务理解两个维度的门槛：
  · 5分(资深)：深刻理解行业核心业务全貌 + 领导过多个大型行业方案项目
  · 4分(专家)：全面理解行业核心业务 + 领导过大型行业方案项目
  · 3分(应用)：全面了解该行业主要核心业务 + 领导过行业方案项目。仅了解部分业务即使领导过项目也不应给3分
  · 2分(参与)：了解该行业部分关键业务 + 参与过相关行业项目（包括参与过详设或实施阶段）。参与过项目但不了解业务只给1分
  · 1分(了解)：对该行业有基础认知，无业务理解
- 运维类能力（运营运维服务）：侧重流程规范、稳定保障、应急响应、持续优化。"独立完成"指能独立处理运维事件并保障系统稳定运行

🔴 技术类能力严格区分规则（极其重要）：
技术类能力（技术服务下的所有子类，包括基础设施、数据管理、人工智能、应用系统、行业方案、定制开发（含信创改造））评估的是【技术实现和技术管理能力】，不是方案编制能力。以下情况必须严格扣分：
- 如果员工仅有方案编制/规划咨询/售前支持经验，而没有实际技术实现经验（系统开发、架构设计、代码编写、系统部署、故障排查等），且未参与过详设或指导技术人员完成编码实现等工作，该技术能力项应给1分（了解）
- ⚠️参与过项目详设并能指导技术人员完成编码实现等工作的，视为具备技术实现经验。主导详设可评至3分（应用级），但在指导下参与详设评2分（参与级）。4分（专家）和5分（资深）仍需具备实际技术实现能力（如系统开发、架构设计、代码编写、系统部署、集成调试、故障排查等），仅凭详设经验不可评至4分及以上
- "做过行业方案"不等于"具备该行业的技术实现能力"。例如：能编写政府信息化规划方案，不等于能独立完成政府信息系统的技术开发和部署
- 如果纪要中明确提到"仅有咨询/方案编制经验，缺乏技术实现经验，也未参与过详设或指导技术实现"，该技术能力项应给1分（了解），不可给2分
- 售前对接、标书制作、项目投标等支持性工作不属于技术实现经验，也不属于"项目参与"，仅做过这些工作的技术能力项应给1分而非2分
⚠️ 行业方案子类特殊规则：行业方案类能力除适用上述技术类严格区分规则外，还必须同时满足"行业业务理解深度"的门槛（见上方行业方案类评分侧重点）。仅了解部分业务且未领导过项目的情况，不应给3分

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
 * 
 * 评分来源区分：
 * - LLM 生成的评分：始终覆盖 answers 中的 rating（访谈评分是输入数据，不是最终评估）
 * - manual_override=true 的评分：保留不变（用户在打分表界面主动修改的评分）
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
            // 只在非手动覆盖时回写 LLM 评分
            // manual_override=true 表示用户主动修改过评分，不应被 LLM 覆盖
            if (!existing.manual_override) {
              existing.rating = score;
            }
          }
        }
      }
    }
  }
  return updatedAnswers;
}

/**
 * 将 answers 中的手动评分覆盖到打分表 Markdown 中对应行
 * 确保 score_table_md 与 answers.rating 数据一致
 * 
 * 逻辑：
 * - 如果 answers[qId].rating 有值（>0），用该值覆盖打分表中的评分和等级
 * - 如果 answers[qId].rating 为空/0，保留 LLM 生成的评分（已在 parseScoreTableToAnswers 中回写到 answers）
 * - 同时更新评分依据，标注"(手动评分)"
 */
export function applyManualRatingsToScoreTable(
  scoreTableMd: string,
  questions: Array<{ id: string; title: string; has_rating?: boolean }>,
  answers: Record<string, unknown>
): string {
  const scorableQuestions = questions.filter(q => q.has_rating !== false);

  // 仅收集 manual_override=true 的手动评分（用户在打分表界面主动修改的评分）
  // 访谈时填的评分是 LLM 的输入数据，不是最终评估，不应覆盖 LLM 评分
  const manualRatings: Map<string, { score: number; level: string }> = new Map();
  for (const q of scorableQuestions) {
    const answer = answers[q.id] as Record<string, unknown> | undefined;
    if (answer && answer.manual_override === true && typeof answer.rating === 'number' && answer.rating > 0) {
      const levelObj = SCORE_LEVELS.find(l => l.score === answer.rating);
      manualRatings.set(q.title, {
        score: answer.rating,
        level: levelObj ? levelObj.level : String(answer.rating),
      });
    }
  }

  if (manualRatings.size === 0) return scoreTableMd;

  const lines = scoreTableMd.split('\n');
  const result: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) {
      result.push(line);
      continue;
    }
    // 跳过表头和分隔行
    if (trimmed.includes('序号') || trimmed.match(/^\|[\s\-|:]+\|$/)) {
      result.push(line);
      continue;
    }

    const cells = trimmed.split('|').map(c => c.trim()).filter(c => c);
    if (cells.length >= 5) {
      const title = cells[2]; // 能力项
      const manualRating = manualRatings.get(title);
      if (manualRating) {
        // 覆盖评分列(索引3)和等级列(索引4)，评分依据列标注手动评分
        cells[3] = String(manualRating.score);
        cells[4] = manualRating.level;
        if (cells.length >= 6) {
          // 保留原始依据，追加手动评分标记
          const originalReason = cells[5];
          if (originalReason.includes('(手动评分)')) {
            cells[5] = originalReason;
          } else {
            cells[5] = `${originalReason} (手动评分)`;
          }
        }
        // 重建 Markdown 行
        result.push(`| ${cells.join(' | ')} |`);
        continue;
      }
    }

    result.push(line);
  }

  return result.join('\n');
}

// ==================== 纪要生成共享逻辑 ====================

/**
 * 纪要生成 system prompt（两个路由共用）
 */
export const SUMMARY_SYSTEM_PROMPT = `你是一位专业的企业人才评估顾问，负责根据员工访谈内容撰写客观详实的访谈纪要。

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

/**
 * 构建纪要生成 user prompt
 */
export function buildSummaryUserPrompt(params: {
  employeeName: string;
  department: string;
  position: string;
  interviewDate: string;
  interviewer?: string;
  questionsList: string;
  manualAnswersSummary?: string;
  hasManualContent?: boolean;
  transcribedText?: string;
}): string {
  const { employeeName, department, position, interviewDate, interviewer, questionsList, manualAnswersSummary, hasManualContent, transcribedText } = params;

  return `请根据以下访谈数据撰写访谈纪要。

员工信息：
- 姓名：${employeeName}
- 部门：${department}
- 职位：${position}
- 访谈日期：${interviewDate}
${interviewer ? `- 访谈人：${interviewer}` : ''}

能力评估问题清单：
${questionsList}
${hasManualContent && manualAnswersSummary ? `\n【用户手动输入】访谈回答（优先级最高）：\n${manualAnswersSummary}` : ''}
${transcribedText ? `\n【录音转写内容】：\n${transcribedText}` : ''}

请撰写详实客观的访谈纪要，每个提到的能力项都应有具体分析。`;
}
