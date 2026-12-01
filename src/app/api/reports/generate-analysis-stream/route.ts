import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth } from '@/lib/auth';
import { LLM_MODEL } from '@/lib/llm-model';

const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

const TECH_SERVICE_SUBS = ['基础设施', '技术能力-基础设施', '数据管理', '技术能力-数据管理',
  '人工智能', '技术能力-人工智能', '应用系统', '技术能力-应用系统',
  '行业方案', '技术能力-行业方案', '定制开发', '技术能力-定制开发'];

function getMajorCategory(cat: string): string {
  if (cat === '规划设计咨询') return '规划设计咨询';
  if (cat === '运营运维服务') return '运营运维服务';
  if (TECH_SERVICE_SUBS.includes(cat) || cat.startsWith('技术能力-')) return '技术服务';
  return cat;
}

function getSubName(cat: string): string {
  if (cat.startsWith('技术能力-')) return cat.replace('技术能力-', '');
  return cat;
}

export async function POST(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;

  // manager 和 viewer 不能生成公司技术能力分析报告
  if (auth.role === 'manager' || auth.role === 'viewer') {
    return new Response(JSON.stringify({ error: '无权限生成此类型报告' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  let controllerClosed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const enqueue = (data: Uint8Array) => {
        if (controllerClosed) return;
        try { controller.enqueue(data); } catch { controllerClosed = true; }
      };
      const close = () => {
        if (controllerClosed) return;
        controllerClosed = true;
        try { controller.close(); } catch { /* already closed */ }
      };

      const sseData = (obj: Record<string, unknown>) =>
        `data: ${JSON.stringify(obj)}\n\n`;

      try {
        const supabase = getSupabaseClient();

        // 获取能力项
        const { data: questions } = await supabase
          .from('interview_questions')
          .select('id, category, title, question_order')
          .order('category')
          .order('question_order');

        const capQuestions = (questions || []).filter(
          (q: { category: string }) => !EXCLUDED_CATEGORIES.includes(q.category)
        );

        // 获取员工评分
        const { data: records } = await supabase
          .from('interview_records')
          .select('employee_name, answers')
          .eq('status', 'completed');

        type EmpData = { name: string; ratings: Record<string, number> };
        const employees: EmpData[] = (records || []).map((r: Record<string, unknown>) => {
          const answers = (r.answers as Record<string, Record<string, unknown>>) || {};
          const ratings: Record<string, number> = {};
          for (const [qId, ans] of Object.entries(answers)) {
            if (ans && typeof ans === 'object' && 'rating' in ans) {
              const rating = (ans as Record<string, unknown>).rating;
              if (typeof rating === 'number' && rating > 0) ratings[qId] = rating;
            }
          }
          return { name: r.employee_name as string, ratings };
        });

        // 获取供应商评分
        const { data: vendors } = await supabase
          .from('vendors')
          .select('company_name, ratings, core_products, core_advantages');

        type VenData = { name: string; ratings: Record<string, number>; coreProducts: string; coreAdvantages: string };
        const vendorList: VenData[] = (vendors || []).map((v: Record<string, unknown>) => ({
          name: v.company_name as string,
          ratings: (v.ratings as Record<string, number>) || {},
          coreProducts: (v.core_products as string) || '',
          coreAdvantages: (v.core_advantages as string) || '',
        }));

        // 构建统计数据
        type QItem = { id: string; category: string; title: string };
        const subOrder = ['规划设计咨询', '基础设施', '数据管理', '人工智能', '应用系统', '行业方案', '定制开发', '运营运维服务'];
        const subMap = new Map<string, QItem[]>();
        for (const q of capQuestions) {
          const sub = getSubName(q.category);
          if (!subMap.has(sub)) subMap.set(sub, []);
          subMap.get(sub)!.push(q as QItem);
        }

        // 构建分析数据文本
        let analysisData = `# 公司技术能力评估数据\n\n`;

        // 大类汇总
        analysisData += `## 一、大类汇总\n\n`;
        analysisData += `| 一级分类 | 能力项数 | 组织均分 | 缺口项数(≤2分) | 强项项数(≥4分) |\n|---|---|---|---|---|\n`;

        for (const major of ['规划设计咨询', '技术服务', '运营运维服务']) {
          const majorQs = capQuestions.filter((q: QItem) => getMajorCategory(q.category) === major);
          const avgs = majorQs.map((q: QItem) => {
            const scores = employees.map((e: EmpData) => e.ratings[q.id]).filter((s): s is number => !!s);
            return scores.length > 0 ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length : 0;
          }).filter((a: number) => a > 0);
          const orgAvg = avgs.length > 0 ? (avgs.reduce((a: number, b: number) => a + b, 0) / avgs.length).toFixed(2) : '0';
          const gaps = majorQs.filter((q: QItem) => {
            const scores = employees.map((e: EmpData) => e.ratings[q.id]).filter((s): s is number => !!s);
            const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
            return avg > 0 && avg <= 2;
          }).length;
          const strong = majorQs.filter((q: QItem) => {
            const scores = employees.map((e: EmpData) => e.ratings[q.id]).filter((s): s is number => !!s);
            const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
            return avg >= 4;
          }).length;
          analysisData += `| ${major} | ${majorQs.length} | ${orgAvg} | ${gaps} | ${strong} |\n`;
        }

        // 各能力项详情
        analysisData += `\n## 二、各能力项评分\n\n`;
        analysisData += `| 二级分类 | 能力项 | 组织均分 | 评分人数 | 重点员工 | 供应商覆盖 |\n|---|---|---|---|---|---|\n`;

        for (const sub of subOrder) {
          const items = subMap.get(sub) || [];
          for (const item of items) {
            const empScores = employees.map((e: EmpData) => e.ratings[item.id]).filter((s): s is number => !!s);
            const avg = empScores.length > 0 ? (empScores.reduce((a, b) => a + b, 0) / empScores.length).toFixed(2) : '0';
            const empTop = employees
              .filter((e: EmpData) => e.ratings[item.id])
              .sort((a, b) => b.ratings[item.id] - a.ratings[item.id])
              .slice(0, 3)
              .map((e: EmpData) => `${e.name}(${e.ratings[item.id]}分)`)
              .join(', ');
            const venCover = vendorList
              .filter((v: VenData) => v.ratings[item.id])
              .map((v: VenData) => `${v.name}(${v.ratings[item.id]}分)`)
              .join(', ');
            analysisData += `| ${sub} | ${item.title} | ${avg} | ${empScores.length} | ${empTop || '-'} | ${venCover || '-'} |\n`;
          }
        }

        // 员工综合评分
        analysisData += `\n## 三、员工综合评分\n\n`;
        analysisData += `| 姓名 | 评分项数 | 平均分 | 强项(≥4分) | 缺口(≤1分) |\n|---|---|---|---|---|\n`;
        for (const emp of employees) {
          const scores = Object.values(emp.ratings);
          const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '0';
          const strong = Object.entries(emp.ratings).filter(([, v]) => v >= 4).map(([k]) => capQuestions.find((q: QItem) => q.id === k)?.title).filter(Boolean).join(', ');
          const gaps = Object.entries(emp.ratings).filter(([, v]) => v <= 1).map(([k]) => capQuestions.find((q: QItem) => q.id === k)?.title).filter(Boolean).join(', ');
          analysisData += `| ${emp.name} | ${scores.length} | ${avg} | ${strong || '-'} | ${gaps || '-'} |\n`;
        }

        // 供应商综合评分
        analysisData += `\n## 四、供应商综合评分\n\n`;
        analysisData += `| 公司名称 | 评分项数 | 平均分 | 擅长领域(≥3分) |\n|---|---|---|---|\n`;
        for (const ven of vendorList) {
          const scores = Object.values(ven.ratings);
          const avg = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '0';
          const strong = Object.entries(ven.ratings).filter(([, v]) => v >= 3).map(([k]) => capQuestions.find((q: QItem) => q.id === k)?.title).filter(Boolean).join(', ');
          analysisData += `| ${ven.name} | ${scores.length} | ${avg} | ${strong || '-'} |\n`;
        }

        // 供应商资源画像（2026 供应商能力梳理表）
        const profiledVendors = vendorList.filter(v => v.coreProducts || v.coreAdvantages);
        if (profiledVendors.length > 0) {
          analysisData += `\n### 供应商资源画像\n\n`;
          for (const ven of profiledVendors) {
            const parts: string[] = [];
            if (ven.coreProducts) parts.push(`核心产品：${ven.coreProducts}`);
            if (ven.coreAdvantages) parts.push(`核心优势：${ven.coreAdvantages}`);
            analysisData += `- **${ven.name}**${parts.length > 0 ? `：${parts.join('；')}。` : ''}\n`;
          }
        }

        // LLM 生成分析
        enqueue(encoder.encode(sseData({ type: 'status', message: '正在生成AI分析报告...' })));

        const { LLMClient, Config, HeaderUtils } = await import('coze-coding-dev-sdk');
        const config = new Config();
        const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
        const llmClient = new LLMClient(config, customHeaders);

        const systemPrompt = `你是一位资深的技术管理顾问，擅长分析企业的技术能力体系，输出专业的分析报告。

请基于提供的公司技术能力评估数据，生成结构化的分析报告。报告要求：
1. 语言专业精练，避免空话套话
2. 每个分析点要有数据支撑
3. 建议要具体可执行，给出优先级
4. 用Markdown格式输出

报告结构：
# 公司技术能力分析报告

## 一、整体能力画像
（总结公司技术能力现状，突出特点和短板）

## 二、大类能力分析
（按规划设计咨询、技术服务、运营运维服务三大类分别分析）

## 三、重点员工分析
（识别各领域的关键人才，评估人才梯队健康度）

## 四、重点供应商分析
（评估供应商资源覆盖情况，结合供应商资源画像的方向/核心产品/核心优势识别与公司自有能力的互补关系，识别补充方向）

## 五、能力提升建议
（按优先级排序，给出1-3年提升路线建议）`;

        const messages = [
          { role: 'system' as const, content: systemPrompt },
          { role: 'user' as const, content: analysisData },
        ];

        const llmStream = llmClient.stream(messages, {
          model: LLM_MODEL,
          temperature: 0.4,
        });

        for await (const chunk of llmStream) {
          if (chunk.content) {
            const text = chunk.content.toString();
            enqueue(encoder.encode(sseData({ type: 'analysis_chunk', content: text })));
          }
          if (controllerClosed) break;
        }

        enqueue(encoder.encode(sseData({ type: 'done' })));
        close();
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : '未知错误';
        console.error('[Reports] AI分析生成失败:', errMsg);
        enqueue(encoder.encode(sseData({ type: 'error', error: errMsg })));
        close();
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
}
