'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import ReactECharts from 'echarts-for-react';
import { request } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { CapabilityDetailPanel } from '@/components/portal/capability-detail-panel';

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

interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

interface DashboardData {
  overview: {
    totalCapabilities: number;
    totalInterviewed: number;
    employeeCompletionRate: number;
    supplierCount: number;
    supplierCompletionRate: number | null;
    expertCount: number;
    expertCompletionRate: number | null;
    companyScore: number;
    gapCount: number;
    uncoveredCount: number;
  };
  sunburstCharts: SunburstChart[];
  categories: Category[];
  gapTop5: { questionId: string; title: string; category: string; companyScore: number; count: number }[];
  recentActivity: { id: string; employeeName: string; department: string; interviewDate: string; createdAt: string }[];
  questionScores: Record<string, QuestionScoreDetail>;
}

// === 颜色 ===
const MAJOR_THEMES: Record<string, { primary: string; secondary: string }> = {
  '规划设计咨询': { primary: '#a78bfa', secondary: '#c4b5fd' },
  '技术服务':     { primary: '#22d3ee', secondary: '#67e8f9' },
  '运营运维服务': { primary: '#fb923c', secondary: '#fdba74' },
};

function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(6,182,212,${alpha})`;
}

// === 大旭日图配置（技术服务 - 灰色正方形框内，直径=80%边长） ===
function getLargeSunburstOption(chart: SunburstChart, dataSources: { employee: boolean; vendor: boolean; expert: boolean }): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.companyScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '55', borderColor: 'rgba(255,255,255,0.2)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.companyScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
        })),
      }));

  // 标题浮层覆盖在图表上方，轮子中心略下移(52%)以避开标题区域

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
      data: seriesData,
      // 外半径150% → 直径=1.5×正方形边长
      radius: ['2%', '150%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '2%', r: hasTwoLevels ? '150%' : '36%',
          label: { fontSize: 11, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
        },
        {
          r0: '36%', r: '72%',
          label: { fontSize: 10, color: '#e2e8f0', fontWeight: 500 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        },
        {
          r0: '72%', r: '150%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
        },
      ],
    },
  };
}

// === 小旭日图配置（规划/运营） ===
function getSmallSunburstOption(chart: SunburstChart, dataSources: { employee: boolean; vendor: boolean; expert: boolean }): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.companyScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '66', borderColor: 'rgba(255,255,255,0.25)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.companyScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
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
      data: seriesData,
      radius: ['12%', '90%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '12%', r: hasTwoLevels ? '90%' : '42%',
          label: { fontSize: 12, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
        },
        ...(hasTwoLevels ? [] : [{
          r0: '42%', r: '62%',
          label: { fontSize: 11, color: '#e2e8f0', fontWeight: 500 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
        }, {
          r0: '62%', r: '90%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
        }]),
      ],
    },
  };
}

// === 环形进度 ===
function RingProgress({ value, size = 36, stroke = 3, color }: { value: number; size?: number; stroke?: number; color: string }) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (value / 100) * circumference;
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s ease' }} />
    </svg>
  );
}

// === 主页面 ===
export default function DashboardPage() {
  const { authenticated, loading: authLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [dataSources, setDataSources] = useState<{ employee: boolean; vendor: boolean; expert: boolean }>({ employee: true, vendor: false, expert: false });
  const [knowledgeStats, setKnowledgeStats] = useState<{
    totalDocs: number; describedCapabilities: number; coveredCapabilities: number;
    categoryCounts: Record<string, number>;
    capabilityDocCounts: Record<string, number>;
    categoryRecentDocs: Record<string, Array<{ id: string; title: string; doc_type: string; knowledge_category: string; updated_at: string }>>;
  } | null>(null);
  const router = useRouter();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) setData(res.data);
    else setError(res.error || '加载失败');
    setLoading(false);
  }, []);

  const loadKnowledgeStats = useCallback(async () => {
    try {
      const res = await request<{
        totalDocs: number; describedCapabilities: number; coveredCapabilities: number;
        categoryCounts: Record<string, number>;
        capabilityDocCounts: Record<string, number>;
        categoryRecentDocs: Record<string, Array<{ id: string; title: string; doc_type: string; knowledge_category: string; updated_at: string }>>;
      }>('/knowledge-stats');
      if (res.success && res.data) setKnowledgeStats(res.data);
    } catch { /* 静默失败，不影响首页 */ }
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadDashboard();
      loadKnowledgeStats();
    }
  }, [authenticated, authLoading, loadDashboard, loadKnowledgeStats]);

  // 大类名 → 能力分析页的 selectedMajor 参数映射
  const MAJOR_PARAM_MAP: Record<string, string> = {
    '规划设计咨询': '规划设计咨询',
    '运营运维服务': '运营运维服务',
    '技术服务': '技术服务',
  };

  const handleSunburstClick = useCallback((params: { data: SunburstChild; treeAncestors?: Array<{ name: string }> }) => {
    if (params.data?.questionId) {
      setSelectedQuestionId(params.data.questionId);
    }
    // 点击小旭日图（规划/运维）的任意扇区，跳转到能力分析页对应大类
    const ancestors = params.treeAncestors || [];
    const chartName = ancestors.length > 0 ? ancestors[ancestors.length - 1]?.name : params.data?.name;
    if (chartName && MAJOR_PARAM_MAP[chartName] && chartName !== '技术服务') {
      router.push(`/capability-analysis?major=${encodeURIComponent(MAJOR_PARAM_MAP[chartName])}`);
    }
  }, [router]);

  // 计算叠加后的旭日图数据（根据选中的数据源取最高分）
  const overlayedCharts = useMemo(() => {
    if (!data) return [];
    return data.sunburstCharts.map(chart => {
      function overlayChild(child: SunburstChild): SunburstChild {
        if (child.questionId) {
          // 叶子节点：根据选中数据源取最高分
          const scores: number[] = [];
          if (dataSources.employee && child.companyScore) scores.push(child.companyScore);
          if (dataSources.expert && child.expertScore) scores.push(child.expertScore);
          if (dataSources.vendor && child.vendorScore) scores.push(child.vendorScore);
          const overlayedScore = scores.length > 0 ? Math.max(...scores) : 0;
          return { ...child, companyScore: overlayedScore };
        }
        // 非叶子节点：递归
        if (child.children) {
          return { ...child, children: child.children.map(overlayChild) };
        }
        return child;
      }
      const newChildren = chart.children.map(overlayChild);
      // 重算大类均分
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

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>加载中...</div>;
  if (!authenticated) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#64748b' }}>请先登录...</div>;
  if (error || !data) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 16 }}>
      <div style={{ color: '#f87171', fontSize: 16 }}>{error || '数据为空'}</div>
      <button onClick={loadDashboard} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', cursor: 'pointer', fontSize: 14 }}>重试</button>
    </div>
  );

  const { overview, questionScores, categories, recentActivity } = data;

  // 分类取出（使用叠加后的数据）
  const planningChart = overlayedCharts.find(c => c.name === '规划设计咨询');
  const techChart = overlayedCharts.find(c => c.name === '技术服务');
  const opsChart = overlayedCharts.find(c => c.name === '运营运维服务');

  return (
    <div style={{
      minHeight: 'calc(100vh - 56px)',
      background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
      color: '#e2e8f0',
      padding: '12px 16px',
    }}>
      {/* ===== 指标栏 ===== */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
        {([
          { label: '能力项总数', value: String(overview.totalCapabilities), icon: '◈', color: '#667eea', ring: false, rv: 0, rc: '', sub: '' },
          { label: '已调研员工', value: String(overview.totalInterviewed), sub: `/30 ${overview.employeeCompletionRate}%`, ring: true, rv: overview.employeeCompletionRate, rc: '#22d3ee' },
          { label: '已入库供应商', value: String(overview.supplierCount), sub: '', ring: true, rv: overview.supplierCount > 0 ? 100 : 0, rc: '#fb923c' },
          { label: '已入库专家', value: String(overview.expertCount), sub: '', ring: true, rv: overview.expertCount > 0 ? 100 : 0, rc: '#a78bfa' },
        ] as const).map((item, i) => (
          <div key={i} style={{
            flex: 1, background: 'rgba(30,41,59,0.8)', borderRadius: 8, padding: '8px 12px',
            border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 10,
          }}>
            {item.ring ? (
              <div style={{ position: 'relative', width: 36, height: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <RingProgress value={item.rv} size={36} stroke={3} color={item.rc} />
                <span style={{ position: 'absolute', fontSize: 8, fontWeight: 700, color: item.rv > 0 ? item.rc : '#64748b' }}>{item.rv > 0 ? `${item.rv}%` : '—'}</span>
              </div>
            ) : (
              <div style={{ width: 32, height: 32, borderRadius: 7, background: `linear-gradient(135deg,${item.color},#764ba2)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>{item.icon}</div>
            )}
            <div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{item.label}</div>
              <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
                {item.value}<span style={{ fontSize: 11, fontWeight: 400, color: '#64748b', marginLeft: 3 }}>{item.sub || ''}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ===== 数据源选择 ===== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8, padding: '0 2px' }}>
        <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>数据源</span>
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
                // 至少保留一个数据源
                if (!next.employee && !next.vendor && !next.expert) return;
                setDataSources(next);
              }}
              style={{ accentColor: ds.color, width: 13, height: 13 }}
            />
            <span style={{ fontSize: 12, color: dataSources[ds.key] ? ds.color : '#64748b', fontWeight: dataSources[ds.key] ? 600 : 400, transition: 'all 0.15s' }}>{ds.label}</span>
          </label>
        ))}
      </div>

      {/* ===== 主区域：左(规划+运营) + 中(技术服务正方形大轮子) + 右(信息面板+知识库预留) ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 12, height: 'calc(100vh - 140px)', minHeight: 500 }}>
        
        {/* 左列：规划 + 运营 上下堆叠 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {planningChart && (
            <div style={{
              flex: 1, background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '8px 8px 2px',
              border: `1px solid ${MAJOR_THEMES['规划设计咨询'].primary}33`,
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', marginBottom: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: MAJOR_THEMES['规划设计咨询'].primary }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{planningChart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({planningChart.itemCount}项)</span>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: planningChart.companyScore > 0 ? getScoreColor(planningChart.companyScore) : '#64748b' }}>{planningChart.companyScore > 0 ? planningChart.companyScore : '—'}</span>
              </div>
              <div style={{ flex: 1 }}>
                <ReactECharts option={getSmallSunburstOption(planningChart, dataSources)} style={{ height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
              </div>
            </div>
          )}
          {opsChart && (
            <div style={{
              flex: 1, background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '8px 8px 2px',
              border: `1px solid ${MAJOR_THEMES['运营运维服务'].primary}33`,
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', marginBottom: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: MAJOR_THEMES['运营运维服务'].primary }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{opsChart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({opsChart.itemCount}项)</span>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: opsChart.companyScore > 0 ? getScoreColor(opsChart.companyScore) : '#64748b' }}>{opsChart.companyScore > 0 ? opsChart.companyScore : '—'}</span>
              </div>
              <div style={{ flex: 1 }}>
                <ReactECharts option={getSmallSunburstOption(opsChart, dataSources)} style={{ height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
              </div>
            </div>
          )}
        </div>

        {/* 中列：技术服务旭日图（评分等级图例浮在底部） */}
        {techChart && (
          <div style={{
            aspectRatio: '1/1',
            background: 'rgba(30,41,59,0.6)', borderRadius: 12,
            border: `1px solid ${MAJOR_THEMES['技术服务'].primary}33`,
            position: 'relative', overflow: 'hidden',
          }}>
            {/* ECharts绝对定位铺满整个灰色框 */}
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
              <ReactECharts option={getLargeSunburstOption(techChart, dataSources)} style={{ width: '100%', height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
            </div>
            {/* 标题浮层：渐变半透明背景，浮在图表上方 */}
            <div style={{ position: 'relative', zIndex: 10, padding: '10px 14px 8px', background: 'linear-gradient(180deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.5) 70%, transparent 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: MAJOR_THEMES['技术服务'].primary }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{techChart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({techChart.itemCount}项能力)</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  能力均分 <span style={{ fontWeight: 700, fontSize: 14, color: techChart.companyScore > 0 ? getScoreColor(techChart.companyScore) : '#64748b' }}>{techChart.companyScore > 0 ? techChart.companyScore : '—'}</span>
                </div>
              </div>
            </div>
            {/* 评分等级图例：浮在图表底部 */}
            <div style={{ position: 'absolute', bottom: 8, left: 12, right: 12, zIndex: 10, background: 'rgba(15,23,42,0.75)', borderRadius: 6, padding: '5px 10px', display: 'flex', alignItems: 'center', gap: 10, backdropFilter: 'blur(4px)' }}>
              {[
                { score: 0, label: '未覆盖', color: '#64748b' },
                { score: 1, label: '了解', color: '#ef4444' },
                { score: 2, label: '参与', color: '#f97316' },
                { score: 3, label: '应用', color: '#eab308' },
                { score: 4, label: '专家', color: '#22c55e' },
                { score: 5, label: '资深', color: '#06b6d4' },
              ].map(item => (
                <div key={item.score} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: item.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>{item.score}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 右列：信息面板 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 评分等级定义 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 6 }}>📊 评分等级</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {[
                { score: 5, label: '资深', desc: '领导过多个大型项目，能够输出方法论', color: '#06b6d4' },
                { score: 4, label: '专家', desc: '领导过大型项目，能指导初级员工', color: '#22c55e' },
                { score: 3, label: '应用', desc: '领导过1-2个项目', color: '#eab308' },
                { score: 2, label: '参与', desc: '在指导下参与过相关项目', color: '#f97316' },
                { score: 1, label: '了解', desc: '对该能力项有基础认知', color: '#ef4444' },
              ].map(item => (
                <div key={item.score} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: item.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: item.color, minWidth: 24 }}>{item.score}-{item.label}</span>
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>{item.desc}</span>
                </div>
              ))}
            </div>
          </div>
          {/* 技术类评分说明 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 6 }}>⚠️ 技术类评分说明</div>
            <div style={{ fontSize: 10, color: '#94a3b8', lineHeight: 1.7 }}>
              技术服务评估的是<strong style={{ color: '#f1f5f9' }}>技术实现与管理能力</strong>，而非方案编制能力：
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
              {[
                '仅做过方案编制/规划咨询/售前支持，无技术实现经验 → 最高1分（了解）',
                '做过行业方案 ≠ 具备该行业技术实现能力',
                '售前对接、标书制作、项目投标等 → 不属于技术实现经验',
              ].map((rule, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 4 }}>
                  <span style={{ fontSize: 9, color: '#64748b', marginTop: 1, flexShrink: 0 }}>•</span>
                  <span style={{ fontSize: 10, color: '#94a3b8', lineHeight: 1.6 }}>{rule}</span>
                </div>
              ))}
            </div>
          </div>
          {/* 知识速览（知识库的门面） */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>📚 知识速览</span>
              <a href="/knowledge" style={{ fontSize: 11, color: '#667eea', textDecoration: 'none', fontWeight: 500 }}>
                进入知识库 →
              </a>
            </div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 8 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#667eea' }}>{knowledgeStats?.totalDocs ?? 0}</div>
                <div style={{ fontSize: 10, color: '#64748b' }}>文档</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#22c55e' }}>{knowledgeStats?.coveredCapabilities ?? 0}<span style={{ fontSize: 11, color: '#64748b' }}>/43</span></div>
                <div style={{ fontSize: 10, color: '#64748b' }}>能力项覆盖</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#f59e0b' }}>{knowledgeStats?.describedCapabilities ?? 0}<span style={{ fontSize: 11, color: '#64748b' }}>/43</span></div>
                <div style={{ fontSize: 10, color: '#64748b' }}>能力说明</div>
              </div>
            </div>
            {knowledgeStats && Object.values(knowledgeStats.categoryRecentDocs).some(arr => arr.length > 0) ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {Object.entries(knowledgeStats.categoryRecentDocs)
                  .flatMap(([cat, arr]) => arr.map(doc => ({ ...doc, _cat: cat })))
                  .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
                  .slice(0, 5)
                  .map(doc => (
                    <a key={doc.id} href={`/knowledge?view=doc-view&docId=${doc.id}`} style={{ display: 'flex', alignItems: 'center', gap: 5, textDecoration: 'none' }}>
                      <span style={{ fontSize: 11 }}>{doc.doc_type === 'wiki' ? '📝' : doc.doc_type === 'link' ? '🔗' : '📄'}</span>
                      <span style={{ fontSize: 11, color: '#cbd5e1', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.title}</span>
                    </a>
                  ))}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: '#475569', fontStyle: 'italic' }}>暂无文档，点击上方进入知识库</div>
            )}
          </div>

          {/* 最新动态 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>📋 最新动态</div>
            {recentActivity.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 11 }}>暂无动态</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {recentActivity.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#667eea', flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: '#cbd5e1', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <b>{item.employeeName}</b> 完成调研
                    </span>
                    <span style={{ fontSize: 10, color: '#64748b', flexShrink: 0 }}>{item.interviewDate}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 能力项详情面板 */}
      <CapabilityDetailPanel
        questionId={selectedQuestionId}
        scores={selectedQuestionId ? questionScores[selectedQuestionId] : undefined}
        categories={categories}
        onClose={() => setSelectedQuestionId(null)}
      />
    </div>
  );
}
