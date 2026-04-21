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

// === 单个大类旭日图 ===
function getSunburstOption(chart: SunburstChart): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.4)', borderWidth: 1 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '66', borderColor: 'rgba(255,255,255,0.25)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.avgScore || 0, 0.8), borderColor: 'rgba(255,255,255,0.4)', borderWidth: 1 },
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
      radius: ['10%', '92%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '10%', r: hasTwoLevels ? '92%' : '38%',
          label: { fontSize: 9, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
        },
        ...(hasTwoLevels ? [] : [{
          r0: '38%', r: '60%',
          label: { fontSize: 8, color: '#e2e8f0' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        }, {
          r0: '60%', r: '92%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
        }]),
      ],
    },
  };
}

// === 环形进度条 ===
function RingProgress({ value, size = 40, stroke = 3, color }: { value: number; size?: number; stroke?: number; color: string }) {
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

  return (
    <div style={{
      minHeight: 'calc(100vh - 56px)',
      background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
      color: '#e2e8f0',
      padding: '16px 20px',
    }}>
      {/* ===== 指标栏 ===== */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        {[
          { label: '能力项总数', value: overview.totalCapabilities, sub: '', icon: '◈', color: '#667eea' },
          { label: '已调研员工', value: overview.totalInterviewed, sub: `/ 30  ${overview.employeeCompletionRate}%`, ring: { v: overview.employeeCompletionRate, c: '#22d3ee' } },
          { label: '已调研供应商', value: '0', sub: '', ring: { v: 0, c: '#fb923c' } },
          { label: '已调研外部专家', value: '0', sub: '', ring: { v: 0, c: '#a78bfa' } },
        ].map((item, i) => (
          <div key={i} style={{
            flex: 1, background: 'rgba(30,41,59,0.8)', borderRadius: 10, padding: '12px 16px',
            border: '1px solid rgba(148,163,184,0.12)', display: 'flex', alignItems: 'center', gap: 12,
          }}>
            {item.ring ? (
              <div style={{ position: 'relative', width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <RingProgress value={item.ring.v} size={40} stroke={3} color={item.ring.c} />
                <span style={{ position: 'absolute', fontSize: 9, fontWeight: 700, color: item.ring.v > 0 ? item.ring.c : '#64748b' }}>{item.ring.v > 0 ? `${item.ring.v}%` : '—'}</span>
              </div>
            ) : (
              <div style={{ width: 36, height: 36, borderRadius: 8, background: `linear-gradient(135deg,${item.color || '#667eea'},#764ba2)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{item.icon}</div>
            )}
            <div>
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{item.label}</div>
              <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
                {item.value}<span style={{ fontSize: 11, fontWeight: 400, color: '#64748b', marginLeft: 4 }}>{item.sub}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ===== 三个旭日图 ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr', gap: 12, marginBottom: 16 }}>
        {sunburstCharts.map(chart => {
          const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
          // 技术服务占中间2倍宽度
          return (
            <div key={chart.name} style={{
              background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '10px 10px 4px',
              border: `1px solid ${theme.primary}33`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px', marginBottom: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: theme.primary }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9' }}>{chart.name}</span>
                  <span style={{ fontSize: 10, color: '#64748b' }}>({chart.itemCount}项)</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  均分 <span style={{ fontWeight: 700, color: chart.avgScore > 0 ? getScoreColor(chart.avgScore) : '#64748b' }}>{chart.avgScore > 0 ? chart.avgScore : '—'}</span>
                </div>
              </div>
              <ReactECharts
                option={getSunburstOption(chart)}
                style={{ height: chart.name === '技术服务' ? '420px' : '420px' }}
                onEvents={{ click: handleSunburstClick }}
                opts={{ renderer: 'canvas' }}
              />
            </div>
          );
        })}
      </div>

      {/* ===== 底部信息栏 ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        {/* 缺口TOP5 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '12px 16px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 10 }}>⚠ 能力缺口 TOP5</div>
          {gapTop5.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: 12 }}>暂无缺口</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {gapTop5.map((item, i) => (
                <div key={item.questionId} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 16, height: 16, borderRadius: '50%', background: i < 2 ? '#ef4444' : '#f97316', color: '#fff', fontSize: 9, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                  <span style={{ flex: 1, fontSize: 11, color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: getScoreColor(item.avgScore), flexShrink: 0 }}>{item.avgScore}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 覆盖情况 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '12px 16px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 10 }}>📊 覆盖情况</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>已覆盖能力</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#22c55e' }}>{overview.totalCapabilities - overview.uncoveredCount - overview.gapCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>能力缺口（&lt;3分）</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#f97316' }}>{overview.gapCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>未覆盖（无评分）</span>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8' }}>{overview.uncoveredCount} 项</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(148,163,184,0.12)', paddingTop: 6 }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>团队均分</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(overview.avgScore) }}>{overview.avgScore > 0 ? overview.avgScore : '—'}</span>
            </div>
          </div>
        </div>

        {/* 最新动态 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 10, padding: '12px 16px', border: '1px solid rgba(148,163,184,0.12)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#f1f5f9', marginBottom: 10 }}>📋 最新动态</div>
          {recentActivity.length === 0 ? (
            <div style={{ color: '#64748b', fontSize: 12 }}>暂无动态</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {recentActivity.map(item => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#667eea', flexShrink: 0 }} />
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
