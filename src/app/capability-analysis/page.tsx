'use client';

import { useState, useEffect, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import { request } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';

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

interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

interface QuestionScoreDetail {
  avgScore: number;
  ratingCount: number;
  distribution: Record<number, number>;
  employees: { name: string; department: string; score: number }[];
}

interface DashboardData {
  overview: {
    totalCapabilities: number;
    totalInterviewed: number;
    employeeCompletionRate: number;
    avgScore: number;
    gapCount: number;
    uncoveredCount: number;
  };
  sunburstCharts: SunburstChart[];
  categories: Category[];
  gapTop5: { questionId: string; title: string; category: string; avgScore: number; count: number }[];
  questionScores: Record<string, QuestionScoreDetail>;
}

// === 颜色 ===
function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(16,185,129,${alpha})`;
}

const SCORE_LABELS: Record<number, string> = { 5: '专家级', 4: '熟练级', 3: '应用级', 2: '了解级', 1: '未知' };

// === Tab 配置 ===
type TabKey = 'employee' | 'supplier' | 'expert';
const TABS: { key: TabKey; label: string; icon: string }[] = [
  { key: 'employee', label: '员工能力分析', icon: '👤' },
  { key: 'supplier', label: '供应商能力分析', icon: '🏢' },
  { key: 'expert', label: '外部专家能力分析', icon: '🎓' },
];

// === 旭日图配置（整体图） ===
function getFullSunburstOption(charts: SunburstChart[]): Record<string, unknown> {
  const themeColors = ['#a78bfa', '#22d3ee', '#fb923c'];
  const data = charts.map((chart, idx) => {
    const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);
    return {
      name: chart.name,
      itemStyle: { color: themeColors[idx] + '55', borderColor: themeColors[idx] + '99', borderWidth: 2 },
      children: hasTwoLevels
        ? chart.children.map(item => ({
            ...item,
            itemStyle: { color: getScoreColor(item.avgScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.5)', borderWidth: 1 },
          }))
        : chart.children.map(sub => ({
            ...sub,
            itemStyle: { color: themeColors[idx] + '66', borderColor: 'rgba(255,255,255,0.3)', borderWidth: 1 },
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
      data,
      radius: ['12%', '92%'],
      center: ['50%', '50%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        {
          r0: '12%', r: '40%',
          label: { fontSize: 12, color: '#fff', fontWeight: 600 },
          itemStyle: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.6)' },
        },
        {
          r0: '40%', r: '62%',
          label: { fontSize: 10, color: '#e2e8f0' },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
        },
        {
          r0: '62%', r: '92%',
          label: { show: false },
          itemStyle: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
        },
      ],
    },
  };
}

// === 主页面 ===
export default function CapabilityAnalysisPage() {
  const { authenticated, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('employee');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedMajor, setSelectedMajor] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) setData(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadData();
    }
  }, [authenticated, authLoading, loadData]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>
        加载中...
      </div>
    );
  }

  // 未登录时显示等待状态
  if (!authenticated) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#64748b' }}>
        请先登录...
      </div>
    );
  }

  if (!data) return <div style={{ padding: 40, color: '#f87171' }}>加载失败</div>;

  const { sunburstCharts, categories, questionScores, overview } = data;

  // 按大类筛选能力项
  const filteredCategories = selectedMajor
    ? categories.filter(c => c.majorCategory === selectedMajor)
    : categories;

  // 缺口统计
  const gapItems: { questionId: string; title: string; category: string; majorCategory: string; avgScore: number; count: number }[] = [];
  const uncoveredItems: { questionId: string; title: string; category: string; majorCategory: string }[] = [];
  for (const cat of filteredCategories) {
    for (const item of cat.items) {
      const sd = questionScores[item.id];
      if (sd && sd.ratingCount > 0) {
        if (sd.avgScore < 3) gapItems.push({ questionId: item.id, title: item.title, category: cat.name, majorCategory: cat.majorCategory, avgScore: sd.avgScore, count: sd.ratingCount });
      } else {
        uncoveredItems.push({ questionId: item.id, title: item.title, category: cat.name, majorCategory: cat.majorCategory });
      }
    }
  }
  gapItems.sort((a, b) => a.avgScore - b.avgScore);

  // 评分分布（按大类）
  const majorScoreData = sunburstCharts.map(chart => ({
    name: chart.name,
    avgScore: chart.avgScore,
    ratingCount: chart.ratingCount,
    itemCount: chart.itemCount,
  }));

  // 建议行动
  function getAction(avgScore: number): { label: string; type: 'cultivate' | 'expert' | 'purchase' } {
    if (avgScore >= 2) return { label: '内部培养提升', type: 'cultivate' };
    if (avgScore >= 1) return { label: '引入专家指导', type: 'expert' };
    return { label: '采购供应商服务', type: 'purchase' };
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
        {TABS.map(tab => (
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
          {/* 大类概览 */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
            {majorScoreData.map(m => (
              <div key={m.name} onClick={() => setSelectedMajor(selectedMajor === m.name ? null : m.name)} style={{
                background: selectedMajor === m.name ? 'rgba(102,126,234,0.15)' : 'rgba(30,41,59,0.8)',
                borderRadius: 10, padding: '14px 18px',
                border: selectedMajor === m.name ? '1px solid rgba(102,126,234,0.4)' : '1px solid rgba(148,163,184,0.12)',
                cursor: 'pointer', transition: 'all 0.2s',
              }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 6 }}>{m.name}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 24, fontWeight: 700, color: m.avgScore > 0 ? getScoreColor(m.avgScore) : '#64748b' }}>
                    {m.avgScore > 0 ? m.avgScore : '—'}
                  </span>
                  <span style={{ fontSize: 11, color: '#64748b' }}>均分 · {m.itemCount}项 · {m.ratingCount}人已评</span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
            {/* 整体旭日图 */}
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>能力全景</div>
              <ReactECharts
                option={getFullSunburstOption(sunburstCharts)}
                style={{ height: '360px' }}
                opts={{ renderer: 'canvas' }}
              />
            </div>

            {/* 缺口统计 */}
            <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>能力缺口分析</div>
                {selectedMajor && (
                  <button onClick={() => setSelectedMajor(null)} style={{ fontSize: 11, color: '#94a3b8', background: 'none', border: '1px solid rgba(148,163,184,0.2)', borderRadius: 4, padding: '2px 8px', cursor: 'pointer' }}>
                    清除筛选
                  </button>
                )}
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
                      const action = getAction(item.avgScore);
                      return (
                        <div key={item.questionId} style={{
                          padding: '10px 12px', borderRadius: 8, marginBottom: 6,
                          background: 'rgba(15,23,42,0.5)', borderLeft: '3px solid ' + getScoreColor(item.avgScore),
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{item.title}</span>
                            <span style={{ fontSize: 14, fontWeight: 700, color: getScoreColor(item.avgScore) }}>{item.avgScore}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 10, color: '#64748b' }}>{item.majorCategory} · {item.category}</span>
                            <span style={{
                              fontSize: 10, padding: '1px 6px', borderRadius: 3,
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
                        <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>{item.majorCategory} · {item.category} · 未评分</div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 详细列表 */}
          <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#f1f5f9', marginBottom: 12 }}>
              全部能力项评分
              {selectedMajor && <span style={{ fontWeight: 400, color: '#94a3b8', marginLeft: 8 }}>筛选: {selectedMajor}</span>}
            </div>
            <div style={{ overflow: 'auto', maxHeight: 400 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>大类</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>子类</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>能力项</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>均分</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>等级</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>已评人数</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCategories.flatMap(cat =>
                    cat.items.map(item => {
                      const sd = questionScores[item.id];
                      const avg = sd?.avgScore ?? 0;
                      const cnt = sd?.ratingCount ?? 0;
                      const level = avg >= 4.5 ? 5 : avg >= 3.5 ? 4 : avg >= 2.5 ? 3 : avg >= 1.5 ? 2 : avg > 0 ? 1 : 0;
                      return (
                        <tr key={item.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
                          <td style={{ padding: '6px 10px', color: '#94a3b8' }}>{cat.majorCategory}</td>
                          <td style={{ padding: '6px 10px', color: '#94a3b8' }}>{cat.name}</td>
                          <td style={{ padding: '6px 10px', color: '#e2e8f0' }}>{item.title}</td>
                          <td style={{ padding: '6px 10px', textAlign: 'center', fontWeight: 700, color: getScoreColor(avg) }}>{avg > 0 ? avg : '—'}</td>
                          <td style={{ padding: '6px 10px', textAlign: 'center', color: getScoreColor(avg), fontSize: 11 }}>{level > 0 ? SCORE_LABELS[level] : '—'}</td>
                          <td style={{ padding: '6px 10px', textAlign: 'center', color: '#94a3b8' }}>{cnt}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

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
        <div style={{ textAlign: 'center', padding: '80px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🏢</div>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>供应商能力分析</div>
          <div style={{ fontSize: 14, color: '#64748b', maxWidth: 400, margin: '0 auto', lineHeight: 1.6 }}>
            尚未开展供应商能力调研。完成供应商访谈后，将在此处展示供应商能力全景、缺口分析和对比数据。
          </div>
        </div>
      )}

      {/* === 外部专家能力分析 === */}
      {activeTab === 'expert' && (
        <div style={{ textAlign: 'center', padding: '80px 20px' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🎓</div>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#f1f5f9', marginBottom: 8 }}>外部专家能力分析</div>
          <div style={{ fontSize: 14, color: '#64748b', maxWidth: 400, margin: '0 auto', lineHeight: 1.6 }}>
            尚未开展外部专家能力调研。完成专家访谈后，将在此处展示外部专家能力全景、缺口分析和对比数据。
          </div>
        </div>
      )}
    </div>
  );
}
