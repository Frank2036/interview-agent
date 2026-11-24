'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ReactECharts from 'echarts-for-react';
import { useAuth } from '@/hooks/use-auth';
import { useApi } from '@/hooks/use-api';
import { ExpertTab } from '@/components/portal/expert-tab';
import { VendorTab } from '@/components/portal/vendor-tab';

// === 类型 ===
interface SunburstChild {
  name: string;
  value?: number;
  questionId?: string;
  companyScore?: number;
  expertScore?: number;
  vendorScore?: number;
  ratingCount?: number;
  expertRatingCount?: number;
  vendorRatingCount?: number;
  children?: SunburstChild[];
}

interface SunburstChart {
  name: string;
  order: number;
  companyScore: number;
  ratingCount: number;
  itemCount: number;
  children: SunburstChild[];
}

interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; capability_type?: 'platform' | 'implementation' | 'service' | 'knowledge'; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

interface QuestionScoreDetail {
  companyScore: number;
  expertScore: number;
  vendorScore: number;
  ratingCount: number;
  expertRatingCount: number;
  vendorRatingCount: number;
  distribution: Record<number, number>;
  employees: { name: string; department: string; score: number }[];
  experts: { name: string; organization: string | null; score: number }[];
  vendors: { company_name: string; score: number }[];
}

interface DashboardData {
  overview: {
    totalCapabilities: number;
    totalInterviewed: number;
    companyScore: number;
    gapCount: number;
    uncoveredCount: number;
  };
  sunburstCharts: SunburstChart[];
  categories: Category[];
  gapTop5: { questionId: string; title: string; category: string; companyScore: number; count: number }[];
  questionScores: Record<string, QuestionScoreDetail>;
}

// === 颜色 ===
function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(6,182,212,${alpha})`;
}

const SCORE_LABELS: Record<number, string> = { 5: '资深', 4: '专家', 3: '应用', 2: '参与', 1: '了解' };

// === 大类主题色 ===
const MAJOR_THEMES: Record<string, { primary: string; bg: string }> = {
  '规划设计咨询': { primary: '#a78bfa', bg: 'rgba(167,139,250,0.12)' },
  '技术服务': { primary: '#22d3ee', bg: 'rgba(34,211,238,0.12)' },
  '运营运维服务': { primary: '#fb923c', bg: 'rgba(251,146,60,0.12)' },
};

// === Tab 配置 ===
type TabKey = 'employee' | 'supplier' | 'expert';
const TABS: { key: TabKey; label: string; icon: string; hidden?: boolean }[] = [
  { key: 'employee', label: '员工能力清单', icon: '👤' },
  { key: 'supplier', label: '供应商能力清单', icon: '🏢' },
  { key: 'expert', label: '专家能力清单', icon: '🎓' },
];

// === 单大类旭日图配置 ===
function getSingleMajorSunburstOption(chart: SunburstChart, dataSources: { employee: boolean; vendor: boolean; expert: boolean }): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);
  // 技术服务项目多用130%，规划/运维项目少用80%
  const maxR = chart.name === '技术服务' ? '130%' : '80%';
  const midR = chart.name === '技术服务' ? '43%' : '27%';
  const innerR = chart.name === '技术服务' ? '78%' : '52%';

  const data = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.companyScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.4)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme ? theme.primary + '55' : 'rgba(100,149,237,0.33)', borderColor: 'rgba(255,255,255,0.3)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.companyScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.4)', borderWidth: 1 },
        })),
      }));

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(15,23,42,0.9)',
      borderColor: 'transparent',
      textStyle: { color: '#e2e8f0', fontSize: 12 },
      formatter: (params: { name: string; data: SunburstChild }) => {
        const d = params.data;
        if (d.companyScore !== undefined) {
          const parts = [`<b>${params.name}</b>`];
          parts.push(`<span style="color:${getScoreColor(d.companyScore)};font-weight:700">${d.companyScore > 0 ? d.companyScore : '—'}</span> (最高分)`);
          if (dataSources.employee && (d.ratingCount || 0) > 0) parts.push(`员工: ${d.ratingCount}人`);
          if (dataSources.expert && (d.expertRatingCount || 0) > 0) parts.push(`专家: ${d.expertRatingCount}人`);
          if (dataSources.vendor && (d.vendorRatingCount || 0) > 0) parts.push(`供应商: ${d.vendorRatingCount}人`);
          return parts.join('<br/>');
        }
        return `<b>${params.name}</b>`;
      },
    },
    series: {
      type: 'sunburst',
      data,
      radius: ['8%', maxR],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { disabled: true },
      levels: [
        {},
        {
          r0: '8%', r: hasTwoLevels ? maxR : midR,
          label: { fontSize: 8, color: '#fff', fontWeight: 500 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
        },
        {
          r0: midR, r: innerR,
          label: { fontSize: 7, color: '#e2e8f0', fontWeight: 400 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        },
        {
          r0: innerR, r: maxR,
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
        },
      ],
    },
  };
}

// === 主页面 ===
export default function CapabilityAnalysisPage() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>加载中...</div>}>
      <CapabilityAnalysisContent />
    </Suspense>
  );
}

function CapabilityAnalysisContent() {
  const { authenticated, loading: authLoading, role } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('employee');
  // 员工能力明细展开（仅 admin/viewer 可展开）
  const [showDetail, setShowDetail] = useState(false);
  // 是否可以查看明细
  const canViewDetail = role === 'admin' || role === 'viewer';
  // 默认选中"技术服务"
  const searchParams = useSearchParams();
  const initialMajor = searchParams.get('major') || '技术服务';
  const [selectedMajor, setSelectedMajor] = useState<string>(initialMajor);
  // 全部能力项查询维度
  const [queryDimension, setQueryDimension] = useState<'capability' | 'person'>('capability');
  // 按人员查看时选中的人
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  // 人员搜索
  const [personSearch, setPersonSearch] = useState('');
  // 展开的行（按能力查看时展示人员详情）
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  // 数据源多选
  const [dataSources, setDataSources] = useState<{ employee: boolean; vendor: boolean; expert: boolean }>({ employee: true, vendor: false, expert: false });

  const { data, loading, reload: loadData } = useApi<DashboardData>('/dashboard', { autoLoad: false });

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadData();
    }
  }, [authenticated, authLoading, loadData]);

  // 聚合所有人员列表（从 questionScores 中提取去重）
  const allPersons = useMemo(() => {
    if (!data) return [];
    const personMap = new Map<string, { name: string; department: string }>();
    for (const sd of Object.values(data.questionScores)) {
      for (const emp of sd.employees) {
        if (!personMap.has(emp.name)) {
          personMap.set(emp.name, { name: emp.name, department: emp.department });
        }
      }
    }
    return Array.from(personMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  }, [data]);

  // 按人员查看：选中人员的各能力项评分
  const personScores = useMemo(() => {
    if (!data || !selectedPerson) return [];
    const result: { questionId: string; title: string; category: string; majorCategory: string; score: number; capabilityType?: string }[] = [];
    for (const cat of data.categories) {
      for (const item of cat.items) {
        const sd = data.questionScores[item.id];
        if (sd) {
          const empScore = sd.employees.find(e => e.name === selectedPerson);
          if (empScore) {
            result.push({ questionId: item.id, title: item.title, category: cat.name, majorCategory: cat.majorCategory, score: empScore.score, capabilityType: item.capability_type });
          }
        }
      }
    }
    return result;
  }, [data, selectedPerson]);

  // 重点员工榜（score >= 3 的员工，按大类分组）
  const topEmployees = useMemo(() => {
    if (!data) return [];
    const empMap = new Map<string, { name: string; department: string; majorCategory: string; category: string; title: string; score: number }>();
    for (const cat of data.categories) {
      for (const item of cat.items) {
        const sd = data.questionScores[item.id];
        if (sd) {
          for (const emp of sd.employees) {
            if (emp.score >= 3) {
              const key = `${emp.name}-${cat.majorCategory}-${item.id}`;
              empMap.set(key, { name: emp.name, department: emp.department, majorCategory: cat.majorCategory, category: cat.name, title: item.title, score: emp.score });
            }
          }
        }
      }
    }
    // 按大类分组
    const grouped = new Map<string, { name: string; department: string; category: string; title: string; score: number }[]>();
    for (const emp of empMap.values()) {
      if (!grouped.has(emp.majorCategory)) grouped.set(emp.majorCategory, []);
      grouped.get(emp.majorCategory)!.push(emp);
    }
    return Array.from(grouped.entries()).map(([major, emps]) => ({
      major,
      employees: emps.sort((a, b) => b.score - a.score),
    }));
  }, [data]);

  // 叠加后的旭日图数据
  const overlayedCharts = useMemo(() => {
    if (!data) return [];
    return data.sunburstCharts.map(chart => {
      function overlayChild(child: SunburstChild): SunburstChild {
        if (child.questionId) {
          const scores: number[] = [];
          if (dataSources.employee && child.companyScore) scores.push(child.companyScore);
          if (dataSources.expert && child.expertScore) scores.push(child.expertScore);
          if (dataSources.vendor && child.vendorScore) scores.push(child.vendorScore);
          const overlayedScore = scores.length > 0 ? Math.max(...scores) : 0;
          return { ...child, companyScore: overlayedScore };
        }
        if (child.children) {
          return { ...child, children: child.children.map(overlayChild) };
        }
        return child;
      }
      const newChildren = chart.children.map(overlayChild);
      const allScores: number[] = [];
      function collectScores(children: SunburstChild[]) {
        for (const c of children) {
          if (c.questionId && c.companyScore && c.companyScore > 0) allScores.push(c.companyScore);
          if (c.children) collectScores(c.children);
        }
      }
      collectScores(newChildren);
      return {
        ...chart,
        children: newChildren,
        companyScore: allScores.length > 0 ? Math.round((allScores.reduce((s, v) => s + v, 0) / allScores.length) * 10) / 10 : 0,
      };
    });
  }, [data, dataSources]);

  // 叠加后的 questionScores（用于缺口分析、评分表等）
  const overlayedQuestionScores = useMemo(() => {
    if (!data) return {};
    const result: Record<string, { companyScore: number; expertScore: number; vendorScore: number; ratingCount: number; expertRatingCount: number; vendorRatingCount: number; distribution: Record<number, number>; employees: { name: string; department: string; score: number }[]; experts: { name: string; organization: string | null; score: number }[]; vendors: { company_name: string; score: number }[] }> = {};
    for (const [qId, sd] of Object.entries(data.questionScores)) {
      const scores: number[] = [];
      if (dataSources.employee && sd.companyScore > 0) scores.push(sd.companyScore);
      if (dataSources.expert && sd.expertScore > 0) scores.push(sd.expertScore);
      if (dataSources.vendor && sd.vendorScore > 0) scores.push(sd.vendorScore);
      const overlayedScore = scores.length > 0 ? Math.max(...scores) : 0;
      result[qId] = { ...sd, companyScore: overlayedScore };
    }
    return result;
  }, [data, dataSources]);

  // 人员搜索过滤
  const filteredPersons = useMemo(() => {
    if (!personSearch) return allPersons;
    return allPersons.filter(p => p.name.includes(personSearch) || p.department.includes(personSearch));
  }, [allPersons, personSearch]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>
        加载中...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#64748b' }}>
        请先登录...
      </div>
    );
  }

  if (!data) return <div style={{ padding: 40, color: '#f87171' }}>加载失败</div>;

  const { categories } = data;
  const sunburstCharts = overlayedCharts;
  const questionScores = overlayedQuestionScores;

  // 当前选中的旭日图数据
  const currentChart = sunburstCharts.find(c => c.name === selectedMajor) || sunburstCharts[0];

  // 按大类筛选能力项
  const filteredCategories = selectedMajor
    ? categories.filter(c => c.majorCategory === selectedMajor)
    : categories;

  // 缺口统计（基于叠加后的分数）
  const gapItems: { questionId: string; title: string; category: string; majorCategory: string; companyScore: number; count: number }[] = [];
  const uncoveredItems: { questionId: string; title: string; category: string; majorCategory: string }[] = [];
  for (const cat of filteredCategories) {
    for (const item of cat.items) {
      const sd = questionScores[item.id];
      const totalCount = (sd?.ratingCount || 0) + (sd?.expertRatingCount || 0) + (sd?.vendorRatingCount || 0);
      if (sd && sd.companyScore > 0) {
        if (sd.companyScore < 3) gapItems.push({ questionId: item.id, title: item.title, category: cat.name, majorCategory: cat.majorCategory, companyScore: sd.companyScore, count: totalCount });
      } else {
        uncoveredItems.push({ questionId: item.id, title: item.title, category: cat.name, majorCategory: cat.majorCategory });
      }
    }
  }
  gapItems.sort((a, b) => a.companyScore - b.companyScore);

  // 评分分布（按大类）
  const majorScoreData = sunburstCharts.map(chart => ({
    name: chart.name,
    companyScore: chart.companyScore,
    ratingCount: chart.ratingCount,
    itemCount: chart.itemCount,
  }));

  // 建议行动
  function getAction(companyScore: number): { label: string; type: 'cultivate' | 'expert' | 'purchase' } {
    if (companyScore >= 2) return { label: '内部培养提升', type: 'cultivate' };
    if (companyScore >= 1) return { label: '引入专家指导', type: 'expert' };
    return { label: '采购供应商服务', type: 'purchase' };
  }

  // 切换展开行
  function toggleRow(questionId: string) {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  }

  return (
    <div style={{
      minHeight: 'calc(100vh - 56px)',
      background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
      color: '#e2e8f0',
      padding: '20px 24px',
    }}>
      {/* === Tab 栏 === */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'rgba(30,41,59,0.8)', borderRadius: 10, padding: 4, width: 'fit-content' }}>
        {TABS.filter(t => !t.hidden).map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
            padding: '10px 24px', borderRadius: 8, border: 'none', cursor: 'pointer',
            background: activeTab === tab.key ? 'linear-gradient(135deg,#667eea,#764ba2)' : 'transparent',
            color: activeTab === tab.key ? '#fff' : '#94a3b8',
            fontSize: 13, fontWeight: 600, transition: 'all 0.2s',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <span>{tab.icon}</span> {tab.label}
          </button>
        ))}
      </div>

      {/* === 员工能力分析 === */}
      {activeTab === 'employee' && (
        <div>
          {/* 大类概览卡片 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
            {majorScoreData.map(m => {
              const theme = MAJOR_THEMES[m.name];
              const isActive = selectedMajor === m.name;
              return (
                <div key={m.name} onClick={() => setSelectedMajor(m.name)} style={{
                  background: isActive ? (theme ? theme.bg : 'rgba(102,126,234,0.15)') : 'rgba(30,41,59,0.8)',
                  borderRadius: 10, padding: '14px 18px',
                  border: isActive ? `1px solid ${theme ? theme.primary + '66' : 'rgba(102,126,234,0.4)'}` : '1px solid rgba(148,163,184,0.12)',
                  cursor: 'pointer', transition: 'all 0.2s',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: theme ? theme.primary : '#667eea' }} />
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>{m.name}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 24, fontWeight: 700, color: m.companyScore > 0 ? getScoreColor(m.companyScore) : '#64748b' }}>
                      {m.companyScore > 0 ? m.companyScore : '—'}
                    </span>
                    <span style={{ fontSize: 11, color: '#64748b' }}>能力均分 · {m.itemCount}项 · {m.ratingCount}人已评</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 数据源选择 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>数据源</span>
            {([
              { key: 'employee' as const, label: '自有员工', color: '#22d3ee' },
              { key: 'vendor' as const, label: '供应商', color: '#fb923c' },
              { key: 'expert' as const, label: '外部专家', color: '#a78bfa' },
            ]).map(ds => (
              <label key={ds.key} style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', userSelect: 'none' }}>
                <input
                  type="checkbox"
                  checked={dataSources[ds.key]}
                  onChange={e => {
                    const next = { ...dataSources, [ds.key]: e.target.checked };
                    if (!next.employee && !next.vendor && !next.expert) return;
                    setDataSources(next);
                  }}
                  style={{ accentColor: ds.color, width: 13, height: 13 }}
                />
                <span style={{ fontSize: 12, color: dataSources[ds.key] ? ds.color : '#64748b', fontWeight: dataSources[ds.key] ? 600 : 400, transition: 'all 0.15s' }}>{ds.label}</span>
              </label>
            ))}
          </div>

          {/* 旭日图 + 缺口分析 */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
            {/* 单大类旭日图 */}
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: MAJOR_THEMES[currentChart.name]?.primary || '#667eea' }} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>{currentChart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({currentChart.itemCount}项能力)</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  能力均分 <span style={{ fontWeight: 700, fontSize: 14, color: currentChart.companyScore > 0 ? getScoreColor(currentChart.companyScore) : '#64748b' }}>{currentChart.companyScore > 0 ? currentChart.companyScore : '—'}</span>
                </div>
              </div>
              <ReactECharts
                option={getSingleMajorSunburstOption(currentChart, dataSources)}
                style={{ height: '380px' }}
                opts={{ renderer: 'canvas' }}
              />
            </div>

            {/* 缺口统计 */}
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>能力缺口分析</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: MAJOR_THEMES[selectedMajor]?.primary || '#667eea' }} />
                  <span style={{ fontSize: 11, color: '#64748b' }}>{selectedMajor}</span>
                </div>
              </div>

              {/* 统计 */}
              <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
                <div style={{ flex: 1, padding: '10px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.15)' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#ef4444' }}>{gapItems.length}</div>
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>能力缺口（&lt;3分）</div>
                </div>
                <div style={{ flex: 1, padding: '10px 12px', borderRadius: 8, background: 'rgba(148,163,184,0.06)', border: '1px solid rgba(148,163,184,0.1)' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#94a3b8' }}>{uncoveredItems.length}</div>
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>未覆盖（无评分）</div>
                </div>
              </div>

              {/* 缺口列表 */}
              <div style={{ maxHeight: 230, overflow: 'auto' }}>
                {gapItems.length === 0 && uncoveredItems.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: 13, textAlign: 'center', padding: '30px 0' }}>暂无缺口数据</div>
                ) : (
                  <>
                    {gapItems.map(item => {
                      const action = getAction(item.companyScore);
                      return (
                        <div key={item.questionId} style={{
                          padding: '10px 12px', borderRadius: 8, marginBottom: 6,
                          background: 'rgba(15,23,42,0.5)', borderLeft: '3px solid ' + getScoreColor(item.companyScore),
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{item.title}</span>
                            <span style={{ fontSize: 14, fontWeight: 700, color: getScoreColor(item.companyScore) }}>{item.companyScore}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: '#64748b' }}>{item.category}</span>
                            <span style={{
                              fontSize: 11, padding: '1px 6px', borderRadius: 3,
                              background: action.type === 'cultivate' ? 'rgba(34,197,94,0.1)' : action.type === 'expert' ? 'rgba(34,211,238,0.1)' : 'rgba(251,146,60,0.1)',
                              color: action.type === 'cultivate' ? '#22c55e' : action.type === 'expert' ? '#22d3ee' : '#fb923c',
                            }}>{action.label}</span>
                          </div>
                        </div>
                      );
                    })}
                    {uncoveredItems.slice(0, 5).map(item => (
                      <div key={item.questionId} style={{
                        padding: '10px 12px', borderRadius: 8, marginBottom: 6,
                        background: 'rgba(15,23,42,0.5)', borderLeft: '3px solid #64748b',
                      }}>
                        <div style={{ fontSize: 12, fontWeight: 500, color: '#94a3b8' }}>{item.title}</div>
                        <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>{item.category} · 未评分</div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 重点员工榜（3分及以上） */}
          {topEmployees.length > 0 && (
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)', marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>重点员工榜</div>
                <span style={{ fontSize: 11, color: '#64748b' }}>3分及以上员工</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {topEmployees.map(group => {
                  const theme = MAJOR_THEMES[group.major];
                  return (
                    <div key={group.major} style={{ background: 'rgba(15,23,42,0.4)', borderRadius: 8, padding: '10px 14px', border: '1px solid rgba(148,163,184,0.08)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: theme?.primary || '#667eea' }} />
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{group.major}</span>
                        <span style={{ fontSize: 10, color: '#64748b', marginLeft: 4 }}>{group.employees.length}人次</span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {group.employees.map((emp, idx) => (
                          <div key={`${emp.name}-${idx}`} style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            padding: '3px 10px', borderRadius: 6,
                            background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(148,163,184,0.1)',
                          }}>
                            <span style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 500 }}>{emp.name}</span>
                            <span style={{ fontSize: 10, color: '#64748b' }}>{emp.title}</span>
                            <span style={{ fontSize: 12, fontWeight: 700, color: getScoreColor(emp.score) }}>{emp.score}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 明细展开按钮（仅 admin/viewer 可见） */}
          {canViewDetail ? (
            <div style={{ marginBottom: 16 }}>
              <button onClick={() => setShowDetail(!showDetail)} style={{
                padding: '8px 20px', borderRadius: 8, border: '1px solid rgba(102,126,234,0.3)',
                background: showDetail ? 'rgba(102,126,234,0.12)' : 'transparent',
                color: '#a5b4fc', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
              }}>
                {showDetail ? '收起明细 ▲' : '查看明细 ▼'}
              </button>
            </div>
          ) : (
            <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 8, background: 'rgba(30,41,59,0.4)', border: '1px solid rgba(148,163,184,0.08)', textAlign: 'center' }}>
              <span style={{ fontSize: 12, color: '#64748b' }}>如需查看员工能力评分明细，请联系管理员</span>
            </div>
          )}

          {/* 全部能力项评分 - 仅 admin/viewer 且展开时显示 */}
          {canViewDetail && showDetail && (
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>
                全部能力项评分
                <span style={{ fontWeight: 400, color: '#94a3b8', marginLeft: 8 }}>
                  {selectedMajor}
                </span>
              </div>
              {/* 维度切换 */}
              <div style={{ display: 'flex', gap: 2, background: 'rgba(15,23,42,0.5)', borderRadius: 6, padding: 2 }}>
                <button onClick={() => setQueryDimension('capability')} style={{
                  padding: '4px 12px', borderRadius: 4, border: 'none', cursor: 'pointer',
                  background: queryDimension === 'capability' ? 'rgba(102,126,234,0.25)' : 'transparent',
                  color: queryDimension === 'capability' ? '#a5b4fc' : '#64748b',
                  fontSize: 11, fontWeight: 500, transition: 'all 0.2s',
                }}>按能力</button>
                <button onClick={() => { setQueryDimension('person'); setSelectedPerson(null); }} style={{
                  padding: '4px 12px', borderRadius: 4, border: 'none', cursor: 'pointer',
                  background: queryDimension === 'person' ? 'rgba(102,126,234,0.25)' : 'transparent',
                  color: queryDimension === 'person' ? '#a5b4fc' : '#64748b',
                  fontSize: 11, fontWeight: 500, transition: 'all 0.2s',
                }}>按人员</button>
              </div>
            </div>

            {/* 按能力查看 */}
            {queryDimension === 'capability' && (
              <div style={{ overflow: 'auto', maxHeight: 500 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
                      <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>子类</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>能力项</th>
                      <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>最高分</th>
                      <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>等级</th>
                      <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>人数</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>评分详情</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCategories.flatMap(cat =>
                      cat.items.map(item => {
                        const sd = questionScores[item.id];
                        const avg = sd?.companyScore ?? 0;
                        const cnt = sd?.ratingCount ?? 0;
                        const level = avg >= 4.5 ? 5 : avg >= 3.5 ? 4 : avg >= 2.5 ? 3 : avg >= 1.5 ? 2 : avg > 0 ? 1 : 0;
                        const isExpanded = expandedRows.has(item.id);
                        return (
                          <Fragment key={item.id}>
                            <tr
                              onClick={() => sd && sd.employees.length > 0 && toggleRow(item.id)}
                              style={{
                                borderBottom: '1px solid rgba(148,163,184,0.06)',
                                cursor: sd && sd.employees.length > 0 ? 'pointer' : 'default',
                                background: isExpanded ? 'rgba(102,126,234,0.06)' : 'transparent',
                              }}
                            >
                              <td style={{ padding: '6px 10px', color: '#94a3b8' }}>{cat.name}</td>
                              <td style={{ padding: '6px 10px', color: '#e2e8f0' }}>
                                {sd && sd.employees.length > 0 && <span style={{ color: '#64748b', marginRight: 4, fontSize: 10 }}>{isExpanded ? '▼' : '▶'}</span>}
                                {item.title}
                              </td>
                              <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 700, color: getScoreColor(avg) }}>{avg > 0 ? avg : '—'}</td>
                              <td style={{ padding: '6px 10px', textAlign: 'center', color: getScoreColor(avg), fontSize: 11 }}>{level > 0 ? SCORE_LABELS[level] : '—'}</td>
                              <td style={{ padding: '6px 10px', textAlign: 'center', color: '#94a3b8' }}>{cnt}</td>
                              <td style={{ padding: '6px 10px', color: '#94a3b8', fontSize: 11 }}>
                                {sd && sd.employees.length > 0
                                  ? sd.employees.sort((a, b) => b.score - a.score).map(e => (
                                      <span key={e.name} style={{ marginRight: 6, whiteSpace: 'nowrap' }}>
                                        {e.name}(<span style={{ color: getScoreColor(e.score), fontWeight: 600 }}>{e.score}</span>)
                                      </span>
                                    ))
                                  : '—'
                                }
                              </td>
                            </tr>
                            {/* 展开行：人员详细信息 */}
                            {isExpanded && sd && sd.employees.length > 0 && (
                              <tr style={{ background: 'rgba(102,126,234,0.04)' }}>
                                <td colSpan={6} style={{ padding: '8px 10px 12px 30px' }}>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                    {sd.employees.sort((a, b) => b.score - a.score).map(emp => (
                                      <div key={emp.name} style={{
                                        display: 'flex', alignItems: 'center', gap: 6,
                                        padding: '4px 10px', borderRadius: 6,
                                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(148,163,184,0.1)',
                                      }}>
                                        <div style={{
                                          width: 20, height: 20, borderRadius: '50%',
                                          background: 'linear-gradient(135deg,#667eea,#764ba2)',
                                          color: '#fff', fontSize: 9, fontWeight: 600,
                                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                        }}>{emp.name.charAt(0)}</div>
                                        <div>
                                          <div style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 500 }}>{emp.name}</div>
                                          <div style={{ fontSize: 10, color: '#64748b' }}>{emp.department}</div>
                                        </div>
                                        <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(emp.score), flexShrink: 0 }}>{emp.score}</span>
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 按人员查看 */}
            {queryDimension === 'person' && (
              <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 16, maxHeight: 500 }}>
                {/* 人员列表 */}
                <div style={{ overflow: 'auto', borderRight: '1px solid rgba(148,163,184,0.1)', paddingRight: 12 }}>
                  <input
                    type="text"
                    placeholder="搜索人员..."
                    value={personSearch}
                    onChange={e => { setPersonSearch(e.target.value); setSelectedPerson(null); }}
                    style={{
                      width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, marginBottom: 8, outline: 'none',
                    }}
                  />
                  {filteredPersons.length === 0 ? (
                    <div style={{ color: '#64748b', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>无匹配人员</div>
                  ) : (
                    filteredPersons.map(p => {
                      const isActive = selectedPerson === p.name;
                      // 计算该人平均分
                      let personTotal = 0; let personCount = 0;
                      for (const cat of categories) {
                        for (const item of cat.items) {
                          const sd = questionScores[item.id];
                          if (sd) {
                            const empScore = sd.employees.find(e => e.name === p.name);
                            if (empScore) { personTotal += empScore.score; personCount++; }
                          }
                        }
                      }
                      const personAvg = personCount > 0 ? Math.round((personTotal / personCount) * 10) / 10 : 0;
                      return (
                        <div
                          key={p.name}
                          onClick={() => setSelectedPerson(p.name)}
                          style={{
                            padding: '8px 10px', borderRadius: 6, marginBottom: 4, cursor: 'pointer',
                            background: isActive ? 'rgba(102,126,234,0.12)' : 'transparent',
                            border: isActive ? '1px solid rgba(102,126,234,0.25)' : '1px solid transparent',
                            transition: 'all 0.15s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{
                              width: 24, height: 24, borderRadius: '50%',
                              background: 'linear-gradient(135deg,#667eea,#764ba2)',
                              color: '#fff', fontSize: 10, fontWeight: 600,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                            }}>{p.name.charAt(0)}</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{p.name}</div>
                              <div style={{ fontSize: 11, color: '#64748b' }}>{p.department} · 均分 <span style={{ fontWeight: 700, color: getScoreColor(personAvg) }}>{personAvg > 0 ? personAvg : '—'}</span></div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* 选中人员的能力项评分 */}
                <div style={{ overflow: 'auto' }}>
                  {!selectedPerson ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: 13 }}>
                      请在左侧选择人员查看其能力评分
                    </div>
                  ) : personScores.length === 0 ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: 13 }}>
                      该人员暂无评分数据
                    </div>
                  ) : (
                    <div>
                      {/* 人员概览 */}
                      <div style={{
                        padding: '12px 16px', borderRadius: 8, marginBottom: 12,
                        background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(148,163,184,0.1)',
                        display: 'flex', alignItems: 'center', gap: 12,
                      }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: '50%',
                          background: 'linear-gradient(135deg,#667eea,#764ba2)',
                          color: '#fff', fontSize: 14, fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>{selectedPerson.charAt(0)}</div>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9' }}>{selectedPerson}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {(() => {
                              const p = allPersons.find(x => x.name === selectedPerson);
                              return p ? p.department : '';
                            })()}
                            {' · '}已评 {personScores.length} 项
                            {' · '}均分 <span style={{ fontWeight: 700, color: getScoreColor(personScores.reduce((s, p) => s + p.score, 0) / personScores.length) }}>
                              {(personScores.reduce((s, p) => s + p.score, 0) / personScores.length).toFixed(1)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 按大类分组显示 - 表格布局 */}
                      {(() => {
                        const grouped = new Map<string, typeof personScores>();
                        for (const ps of personScores) {
                          if (!grouped.has(ps.majorCategory)) grouped.set(ps.majorCategory, []);
                          grouped.get(ps.majorCategory)!.push(ps);
                        }
                        return Array.from(grouped.entries()).map(([major, items]) => {
                          const theme = MAJOR_THEMES[major];
                          const majorAvg = items.reduce((s, p) => s + p.score, 0) / items.length;
                          return (
                            <div key={`person-${selectedPerson}-${major}`} style={{
                              marginBottom: 10,
                              background: 'rgba(15,23,42,0.4)',
                              borderRadius: 8,
                              border: '1px solid rgba(148,163,184,0.08)',
                              overflow: 'hidden',
                            }}>
                              {/* 大类标题栏 */}
                              <div style={{
                                display: 'flex', alignItems: 'center', gap: 6,
                                padding: '8px 12px',
                                background: theme?.bg || 'rgba(102,126,234,0.08)',
                                borderBottom: '1px solid rgba(148,163,184,0.08)',
                              }}>
                                <span style={{ width: 6, height: 6, borderRadius: '50%', background: theme?.primary || '#667eea' }} />
                                <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{major}</span>
                                <span style={{ fontSize: 11, color: '#64748b', marginLeft: 4 }}>均分 <span style={{ fontWeight: 700, color: getScoreColor(majorAvg) }}>{majorAvg.toFixed(1)}</span></span>
                                <span style={{ fontSize: 10, color: '#475569', marginLeft: 'auto' }}>{items.length}项</span>
                              </div>
                              {/* 能力项表格 */}
                              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                <tbody>
                                  {items.map((item, idx) => (
                                    <tr key={item.questionId} style={{
                                      background: idx % 2 === 0 ? 'transparent' : 'rgba(148,163,184,0.03)',
                                    }}>
                                      <td style={{ padding: '5px 12px', color: '#cbd5e1', width: '55%' }}>
                                        {item.title}
                                        {item.capabilityType === 'platform' && (
                                          <span style={{ marginLeft: 6, padding: '1px 5px', borderRadius: 3, fontSize: 9, background: 'rgba(251,146,60,0.15)', color: '#fb923c', border: '1px solid rgba(251,146,60,0.3)' }}>平台</span>
                                        )}
                                      </td>
                                      <td style={{ padding: '5px 8px', color: '#64748b', fontSize: 10, width: '25%' }}>{item.category}</td>
                                      <td style={{
                                        padding: '5px 12px', textAlign: 'center', fontWeight: 700,
                                        color: getScoreColor(item.score), width: '12%',
                                      }}>{item.score}</td>
                                      <td style={{
                                        padding: '3px 8px', textAlign: 'center', width: '8%',
                                      }}>
                                        <span style={{
                                          fontSize: 10, padding: '1px 5px', borderRadius: 3,
                                          background: getScoreColor(item.score, 0.15), color: getScoreColor(item.score),
                                        }}>{SCORE_LABELS[item.score] || '—'}</span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* 评分标准 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '14px 18px', border: '1px solid rgba(148,163,184,0.12)', marginTop: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>评分标准</div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              {[5, 4, 3, 2, 1].map(level => (
                <div key={level} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ width: 20, height: 20, borderRadius: 4, background: getScoreColor(level, 0.2), color: getScoreColor(level), fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{level}</span>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>{SCORE_LABELS[level]}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* === 供应商能力分析 === */}
      {activeTab === 'supplier' && (
        <VendorTab categories={categories} />
      )}

      {/* === 专家资源 === */}
      {activeTab === 'expert' && (
        <ExpertTab categories={categories} />
      )}
    </div>
  );
}

// Fragment 辅助（避免 import React）
function Fragment({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
