'use client';

import { useState, useEffect, useCallback } from 'react';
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

// === 颜色映射 ===
const MAJOR_THEMES: Record<string, { primary: string; secondary: string; bg: string; glow: string }> = {
  '规划设计咨询': { primary: '#a78bfa', secondary: '#c4b5fd', bg: 'rgba(167,139,250,0.08)', glow: 'rgba(167,139,250,0.25)' },
  '技术服务':     { primary: '#22d3ee', secondary: '#67e8f9', bg: 'rgba(34,211,238,0.08)', glow: 'rgba(34,211,238,0.25)' },
  '运营运维服务': { primary: '#fb923c', secondary: '#fdba74', bg: 'rgba(251,146,60,0.08)', glow: 'rgba(251,146,60,0.25)' },
};

function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(16,185,129,${alpha})`;
}

// === 综合旭日图配置（单图包含三大类） ===
function getCombinedSunburstOption(charts: SunburstChart[]): Record<string, unknown> {
  const themeColors = ['#a78bfa', '#22d3ee', '#fb923c'];
  const data = charts.map((chart, idx) => {
    const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);
    return {
      name: chart.name,
      itemStyle: { color: themeColors[idx] + '44', borderColor: themeColors[idx] + '99', borderWidth: 2 },
      children: hasTwoLevels
        ? chart.children.map(item => ({
            ...item,
            itemStyle: { color: getScoreColor(item.avgScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.5)', borderWidth: 1 },
          }))
        : chart.children.map(sub => ({
            ...sub,
            itemStyle: { color: themeColors[idx] + '55', borderColor: 'rgba(255,255,255,0.3)', borderWidth: 1 },
            children: sub.children?.map(item => ({
              ...item,
              itemStyle: { color: getScoreColor(item.avgScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.5)', borderWidth: 1 },
            })),
          })),
    };
  });

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(15,23,42,0.9)',
      borderColor: 'transparent',
      textStyle: { color: '#e2e8f0', fontSize: 13 },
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
      data,
      radius: ['10%', '93%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '10%', r: '35%',
          label: { fontSize: 13, color: '#fff', fontWeight: 700 },
          itemStyle: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
        },
        {
          r0: '35%', r: '58%',
          label: { fontSize: 11, color: '#e2e8f0' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
        },
        {
          r0: '58%', r: '93%',
          label: { fontSize: 10, color: '#cbd5e1', rotate: 'tangential' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        },
      ],
    },
  };
}

// === 单个大类旭日图配置 ===
function getSingleSunburstOption(chart: SunburstChart): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.avgScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.6)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '99', borderColor: 'rgba(255,255,255,0.4)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.avgScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.6)', borderWidth: 1 },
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
      radius: ['15%', '90%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '15%', r: hasTwoLevels ? '90%' : '42%',
          label: { fontSize: 11, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
        },
        ...(hasTwoLevels ? [] : [{
          r0: '42%', r: '62%',
          label: { fontSize: 10, color: '#e2e8f0' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
        }, {
          r0: '62%', r: '90%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        }]),
      ],
    },
  };
}

// === 环形进度条 ===
function RingProgress({ value, size = 48, stroke = 4, color }: { value: number; size?: number; stroke?: number; color: string }) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (value / 100) * circumference;
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 1s ease' }} />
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
  const [activeSunburst, setActiveSunburst] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) setData(res.data);
    else setError(res.error || '加载失败');
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadDashboard();
    }
  }, [authenticated, authLoading, loadDashboard]);

  const handleSunburstClick = useCallback((params: { data: SunburstChild }) => {
    if (params.data?.questionId) setSelectedQuestionId(params.data.questionId);
  }, []);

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

  if (error || !data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: 16 }}>
        <div style={{ color: '#f87171', fontSize: 16 }}>{error || '数据为空'}</div>
        <button onClick={loadDashboard} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', cursor: 'pointer', fontSize: 14 }}>
          重试
        </button>
      </div>
    );
  }

  const { overview, sunburstCharts, questionScores, categories, gapTop5, recentActivity } = data;

  // 找到当前选中的旭日图
  const selectedChart = activeSunburst
    ? sunburstCharts.find(c => c.name === activeSunburst)
    : null;

  return (
    <div style={{
      minHeight: 'calc(100vh - 56px)',
      background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
      color: '#e2e8f0',
      padding: '20px 24px',
      overflowX: 'hidden',
    }}>
      {/* ===== 顶部指标栏 ===== */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 16,
        marginBottom: 20,
      }}>
        {/* 能力项总数 */}
        <div style={{
          background: 'rgba(30,41,59,0.8)', borderRadius: 12, padding: '16px 20px',
          border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 16,
        }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: 'linear-gradient(135deg,#667eea,#764ba2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>◈</div>
          <div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>能力项总数</div>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>{overview.totalCapabilities}</div>
          </div>
        </div>

        {/* 员工调研 */}
        <div style={{
          background: 'rgba(30,41,59,0.8)', borderRadius: 12, padding: '16px 20px',
          border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{ position: 'relative', width: 48, height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <RingProgress value={overview.employeeCompletionRate} size={48} stroke={4} color="#22d3ee" />
            <span style={{ position: 'absolute', fontSize: 10, fontWeight: 700, color: '#22d3ee' }}>{overview.employeeCompletionRate}%</span>
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>已调研员工</div>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>
              {overview.totalInterviewed}<span style={{ fontSize: 13, fontWeight: 400, color: '#64748b', marginLeft: 4 }}>/ 30</span>
            </div>
          </div>
        </div>

        {/* 供应商调研 */}
        <div style={{
          background: 'rgba(30,41,59,0.8)', borderRadius: 12, padding: '16px 20px',
          border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{ position: 'relative', width: 48, height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <RingProgress value={0} size={48} stroke={4} color="#fb923c" />
            <span style={{ position: 'absolute', fontSize: 10, fontWeight: 700, color: '#64748b' }}>—</span>
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>已调研供应商</div>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1, color: '#64748b' }}>0</div>
          </div>
        </div>

        {/* 外部专家调研 */}
        <div style={{
          background: 'rgba(30,41,59,0.8)', borderRadius: 12, padding: '16px 20px',
          border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{ position: 'relative', width: 48, height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <RingProgress value={0} size={48} stroke={4} color="#a78bfa" />
            <span style={{ position: 'absolute', fontSize: 10, fontWeight: 700, color: '#64748b' }}>—</span>
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 2 }}>已调研外部专家</div>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1, color: '#64748b' }}>0</div>
          </div>
        </div>
      </div>

      {/* ===== 主区域：旭日图 + 侧栏 ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16, marginBottom: 20 }}>
        {/* 左侧：综合旭日图 */}
        <div style={{
          background: 'rgba(30,41,59,0.6)', borderRadius: 14, padding: 16,
          border: '1px solid rgba(148,163,184,0.12)', position: 'relative',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9' }}>技术能力图谱</div>
            {/* 三大类快速筛选按钮 */}
            <div style={{ display: 'flex', gap: 6 }}>
              {sunburstCharts.map(chart => {
                const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
                const isActive = activeSunburst === chart.name;
                return (
                  <button key={chart.name} onClick={() => setActiveSunburst(isActive ? null : chart.name)} style={{
                    padding: '4px 12px', borderRadius: 6, cursor: 'pointer',
                    fontSize: 11, fontWeight: 600,
                    background: isActive ? theme.primary + '33' : 'rgba(148,163,184,0.08)',
                    color: isActive ? theme.primary : '#94a3b8',
                    border: `1px solid ${isActive ? theme.primary + '66' : 'rgba(148,163,184,0.12)'}`,
                    transition: 'all 0.2s',
                  }}>
                    {chart.name} ({chart.itemCount})
                  </button>
                );
              })}
            </div>
          </div>
          <ReactECharts
            option={selectedChart ? getSingleSunburstOption(selectedChart) : getCombinedSunburstOption(sunburstCharts)}
            style={{ height: '440px' }}
            onEvents={{ click: handleSunburstClick }}
            opts={{ renderer: 'canvas' }}
          />
        </div>

        {/* 右侧：三大类概览卡片 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sunburstCharts.map(chart => {
            const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
            const isActive = activeSunburst === chart.name;
            return (
              <div key={chart.name} onClick={() => setActiveSunburst(isActive ? null : chart.name)} style={{
                background: isActive ? theme.bg : 'rgba(30,41,59,0.6)',
                borderRadius: 12, padding: '16px 18px',
                border: `1px solid ${isActive ? theme.primary + '44' : 'rgba(148,163,184,0.12)'}`,
                cursor: 'pointer', transition: 'all 0.2s',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: theme.primary, display: 'inline-block', flexShrink: 0 }} />
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9', flex: 1 }}>{chart.name}</span>
                  <span style={{ fontSize: 20, fontWeight: 700, color: chart.avgScore > 0 ? getScoreColor(chart.avgScore) : '#64748b' }}>
                    {chart.avgScore > 0 ? chart.avgScore : '—'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 11, color: '#94a3b8' }}>
                  <span>{chart.itemCount} 项能力</span>
                  <span>{chart.ratingCount} 人已评</span>
                  <span style={{ color: chart.avgScore >= 3 ? '#22c55e' : chart.avgScore > 0 ? '#f97316' : '#64748b' }}>
                    {chart.avgScore >= 3 ? '达标' : chart.avgScore > 0 ? '待提升' : '未评估'}
                  </span>
                </div>
                {/* 子类评分条 */}
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {chart.children.map(sub => {
                    const subAvg = sub.children
                      ? sub.children.reduce((s, c) => s + (c.avgScore || 0), 0) / sub.children.length
                      : (sub.avgScore || 0);
                    return (
                      <div key={sub.name} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', width: 56, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.name}</span>
                        <div style={{ flex: 1, height: 3, background: 'rgba(148,163,184,0.1)', borderRadius: 2, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${(subAvg / 5) * 100}%`, background: getScoreColor(subAvg), borderRadius: 2, transition: 'width 0.5s ease' }} />
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 600, color: getScoreColor(subAvg), width: 18, textAlign: 'right', flexShrink: 0 }}>{subAvg > 0 ? subAvg.toFixed(1) : '—'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ===== 底部信息栏 ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        {/* 缺口TOP5 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '16px 20px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 12 }}>
            ⚠ 能力缺口 TOP5
          </div>
          {gapTop5.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: 13 }}>暂无缺口</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {gapTop5.map((item, i) => (
                <div key={item.questionId} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 18, height: 18, borderRadius: '50%', background: i < 2 ? '#ef4444' : '#f97316', color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {i + 1}
                  </span>
                  <span style={{ flex: 1, fontSize: 12, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(item.avgScore), flexShrink: 0 }}>{item.avgScore}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 覆盖情况 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '16px 20px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 12 }}>
            📊 覆盖情况
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>已覆盖能力</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#22c55e' }}>{overview.totalCapabilities - overview.uncoveredCount - overview.gapCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>能力缺口（&lt;3分）</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#f97316' }}>{overview.gapCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>未覆盖（无评分）</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8' }}>{overview.uncoveredCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(148,163,184,0.12)', paddingTop: 8 }}>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>团队均分</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: getScoreColor(overview.avgScore) }}>{overview.avgScore > 0 ? overview.avgScore : '—'}</span>
            </div>
          </div>
        </div>

        {/* 最新动态 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '16px 20px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 12 }}>
            📋 最新动态
          </div>
          {recentActivity.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: 13 }}>暂无动态</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recentActivity.map(item => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#667eea', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: '#cbd5e1', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <b>{item.employeeName}</b> 完成调研
                  </span>
                  <span style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }}>{item.interviewDate}</span>
                </div>
              ))}
            </div>
          )}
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
