'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import ReactECharts from 'echarts-for-react';
import { request } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { CapabilityDetailPanel } from '@/components/portal/capability-detail-panel';

// === 类型 ===
interface SunburstChild {
  name: string;
  value?: number;
  questionId?: string;
  avgScore?: number;
  ratingCount?: number;
  children?: SunburstChild[];
}

interface SunburstChart {
  name: string;
  order: number;
  avgScore: number;
  ratingCount: number;
  itemCount: number;
  children: SunburstChild[];
}

interface QuestionScoreDetail {
  avgScore: number;
  ratingCount: number;
  distribution: Record<number, number>;
  employees: { name: string; department: string; score: number }[];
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
    avgScore: number;
    gapCount: number;
    uncoveredCount: number;
  };
  sunburstCharts: SunburstChart[];
  categories: Category[];
  gapTop5: { questionId: string; title: string; category: string; avgScore: number; count: number }[];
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
  return `rgba(16,185,129,${alpha})`;
}

// === 大旭日图配置（技术服务 - 灰色正方形框内，直径=80%边长） ===
function getLargeSunburstOption(chart: SunburstChart, squarePx: number): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '55', borderColor: 'rgba(255,255,255,0.2)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
        })),
      }));

  // 标题栏+padding约46px，轮子中心下移补偿，让轮子在剩余空间居中
  // 标题占46px，剩余高度=squarePx-46，轮子中心=46+(squarePx-46)/2
  const centerYPercent = ((46 + (squarePx - 46) / 2) / squarePx * 100).toFixed(1);

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(15,23,42,0.9)',
      borderColor: 'transparent',
      textStyle: { color: '#e2e8f0', fontSize: 12 },
      formatter: (params: { name: string; data: SunburstChild }) => {
        const d = params.data;
        if (d.avgScore !== undefined) {
          return `<b>${params.name}</b><br/>评分: <span style="color:${getScoreColor(d.avgScore)};font-weight:700">${d.avgScore > 0 ? d.avgScore : '—'}</span><br/>人数: ${d.ratingCount || 0}`;
        }
        return `<b>${params.name}</b>`;
      },
    },
    series: {
      type: 'sunburst',
      data: seriesData,
      // 外半径80% → 直径=80%×正方形边长
      radius: ['2%', '80%'],
      center: ['50%', `${centerYPercent}%`],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '2%', r: hasTwoLevels ? '80%' : '22%',
          label: { fontSize: 8, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
        },
        {
          r0: '22%', r: '40%',
          label: { fontSize: 7, color: '#e2e8f0' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        },
        {
          r0: '40%', r: '80%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
        },
      ],
    },
  };
}

// === 小旭日图配置（规划/运营） ===
function getSmallSunburstOption(chart: SunburstChart): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '66', borderColor: 'rgba(255,255,255,0.25)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1 },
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
        if (d.avgScore !== undefined) {
          return `<b>${params.name}</b><br/>评分: <span style="color:${getScoreColor(d.avgScore)};font-weight:700">${d.avgScore > 0 ? d.avgScore : '—'}</span><br/>人数: ${d.ratingCount || 0}`;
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
          label: { fontSize: 9, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
        },
        ...(hasTwoLevels ? [] : [{
          r0: '42%', r: '62%',
          label: { fontSize: 8, color: '#e2e8f0' },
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

  // 动态测量中列可用空间，灰色框本身就是正方形
  const techWrapperRef = useRef<HTMLDivElement>(null);
  const [techSquarePx, setTechSquarePx] = useState(500);
  const [debugInfo, setDebugInfo] = useState('waiting...');

  useEffect(() => {
    const measure = () => {
      if (techWrapperRef.current) {
        const rect = techWrapperRef.current.getBoundingClientRect();
        const sq = Math.max(200, Math.min(rect.width, rect.height));
        setTechSquarePx(sq);
        setDebugInfo(`w=${Math.round(rect.width)} h=${Math.round(rect.height)} sq=${Math.round(sq)}`);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [data]); // data变化后重新测量

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) setData(res.data);
    else setError(res.error || '加载失败');
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) loadDashboard();
  }, [authenticated, authLoading, loadDashboard]);

  const handleSunburstClick = useCallback((params: { data: SunburstChild }) => {
    if (params.data?.questionId) setSelectedQuestionId(params.data.questionId);
  }, []);

  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>加载中...</div>;
  if (!authenticated) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#64748b' }}>请先登录...</div>;
  if (error || !data) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 16 }}>
      <div style={{ color: '#f87171', fontSize: 16 }}>{error || '数据为空'}</div>
      <button onClick={loadDashboard} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', cursor: 'pointer', fontSize: 14 }}>重试</button>
    </div>
  );

  const { overview, sunburstCharts, questionScores, categories, gapTop5, recentActivity } = data;

  // 分类取出
  const planningChart = sunburstCharts.find(c => c.name === '规划设计咨询');
  const techChart = sunburstCharts.find(c => c.name === '技术服务');
  const opsChart = sunburstCharts.find(c => c.name === '运营运维服务');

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
          { label: '已调研供应商', value: '0', sub: '', ring: true, rv: 0, rc: '#fb923c' },
          { label: '已调研外部专家', value: '0', sub: '', ring: true, rv: 0, rc: '#a78bfa' },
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
              <div style={{ fontSize: 10, color: '#94a3b8' }}>{item.label}</div>
              <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>
                {item.value}<span style={{ fontSize: 10, fontWeight: 400, color: '#64748b', marginLeft: 3 }}>{item.sub || ''}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ===== 主区域：左(规划+运营) + 中(技术服务正方形大轮子) + 右(信息面板+知识库预留) ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr 230px', gap: 12, height: 'calc(100vh - 140px)', minHeight: 500 }}>
        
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
                  <span style={{ fontSize: 10, fontWeight: 600, color: '#f1f5f9' }}>{planningChart.name}</span>
                  <span style={{ fontSize: 9, color: '#64748b' }}>({planningChart.itemCount}项)</span>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: planningChart.avgScore > 0 ? getScoreColor(planningChart.avgScore) : '#64748b' }}>{planningChart.avgScore > 0 ? planningChart.avgScore : '—'}</span>
              </div>
              <div style={{ flex: 1 }}>
                <ReactECharts option={getSmallSunburstOption(planningChart)} style={{ height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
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
                  <span style={{ fontSize: 10, fontWeight: 600, color: '#f1f5f9' }}>{opsChart.name}</span>
                  <span style={{ fontSize: 9, color: '#64748b' }}>({opsChart.itemCount}项)</span>
                </div>
                <span style={{ fontSize: 10, fontWeight: 700, color: opsChart.avgScore > 0 ? getScoreColor(opsChart.avgScore) : '#64748b' }}>{opsChart.avgScore > 0 ? opsChart.avgScore : '—'}</span>
              </div>
              <div style={{ flex: 1 }}>
                <ReactECharts option={getSmallSunburstOption(opsChart)} style={{ height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
              </div>
            </div>
          )}
        </div>

        {/* 中列：测量wrapper → 灰色正方形框 → ECharts直接渲染 */}
        <div ref={techWrapperRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {techChart && (
            <div style={{
              // 灰色框本身就是正方形
              width: techSquarePx,
              height: techSquarePx,
              background: 'rgba(30,41,59,0.6)', borderRadius: 12,
              border: `1px solid ${MAJOR_THEMES['技术服务'].primary}33`,
              display: 'flex', flexDirection: 'column',
              padding: '10px 10px 6px',
              overflow: 'hidden',
              position: 'relative',
            }}>
              {/* DEBUG: 显示实际数值 */}
              <div style={{ position: 'absolute', top: 2, right: 6, fontSize: 10, color: '#f87171', zIndex: 999 }}>
                {debugInfo}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 6px', marginBottom: 4, flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: MAJOR_THEMES['技术服务'].primary }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{techChart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({techChart.itemCount}项能力)</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  均分 <span style={{ fontWeight: 700, fontSize: 14, color: techChart.avgScore > 0 ? getScoreColor(techChart.avgScore) : '#64748b' }}>{techChart.avgScore > 0 ? techChart.avgScore : '—'}</span>
                </div>
              </div>
              {/* ECharts直接占满灰色框剩余空间，radius基准=灰色框 */}
              <div style={{ flex: 1, width: '100%' }}>
                <ReactECharts option={getLargeSunburstOption(techChart, techSquarePx)} style={{ width: '100%', height: '100%' }} onEvents={{ click: handleSunburstClick }} opts={{ renderer: 'canvas' }} />
              </div>
            </div>
          )}
        </div>

        {/* 右列：信息面板 + 知识库预留 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 缺口TOP5 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>⚠ 缺口 TOP5</div>
            {gapTop5.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 11 }}>暂无缺口</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {gapTop5.map((item, i) => (
                  <div key={item.questionId} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 14, height: 14, borderRadius: '50%', background: i < 2 ? '#ef4444' : '#f97316', color: '#fff', fontSize: 8, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                    <span style={{ flex: 1, fontSize: 10, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: getScoreColor(item.avgScore), flexShrink: 0 }}>{item.avgScore}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 覆盖情况 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>📊 覆盖情况</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>已覆盖</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: '#22c55e' }}>{overview.totalCapabilities - overview.uncoveredCount - overview.gapCount} 项</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>缺口(&lt;3分)</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: '#f97316' }}>{overview.gapCount} 项</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>未覆盖</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8' }}>{overview.uncoveredCount} 项</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(148,163,184,0.1)', paddingTop: 5 }}>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>团队均分</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: getScoreColor(overview.avgScore) }}>{overview.avgScore > 0 ? overview.avgScore : '—'}</span>
              </div>
            </div>
          </div>

          {/* 最新动态 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '10px 12px', border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>📋 最新动态</div>
            {recentActivity.length === 0 ? (
              <div style={{ color: '#64748b', fontSize: 11 }}>暂无动态</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {recentActivity.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#667eea', flexShrink: 0 }} />
                    <span style={{ fontSize: 10, color: '#cbd5e1', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <b>{item.employeeName}</b> 完成调研
                    </span>
                    <span style={{ fontSize: 9, color: '#64748b', flexShrink: 0 }}>{item.interviewDate}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 知识库（预留位置） */}
          <div style={{
            flex: 1, background: 'rgba(30,41,59,0.35)', borderRadius: 10, padding: '14px 12px',
            border: '1px dashed rgba(148,163,184,0.2)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}>
            <span style={{ fontSize: 22, opacity: 0.3 }}>📚</span>
            <span style={{ fontSize: 10, color: '#475569', fontWeight: 500 }}>知识库</span>
            <span style={{ fontSize: 9, color: '#334155' }}>即将上线</span>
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
