'use client';

import { useState, useEffect, useCallback } from 'react';
import ReactECharts from 'echarts-for-react';
import { request } from '@/lib/api';
import { CapabilityDetailPanel } from '@/components/portal/capability-detail-panel';

// === 类型定义 ===
interface OverviewData {
  totalInterviewed: number;
  avgScore: number;
  gapCount: number;
  uncoveredCount: number;
  totalCapabilities: number;
}

interface SunburstItem {
  name: string;
  value?: number;
  questionId?: string;
  avgScore?: number;
  ratingCount?: number;
  children?: SunburstItem[];
}

interface GapItem {
  questionId: string;
  title: string;
  category: string;
  avgScore: number;
  count: number;
}

interface RecentActivity {
  id: string;
  employeeName: string;
  department: string;
  interviewDate: string;
  createdAt: string;
}

interface DepartmentItem {
  name: string;
  count: number;
}

interface CategoryScore {
  name: string;
  avgScore: number;
  ratingCount: number;
  type: 'major' | 'sub';
}

interface QuestionScoreDetail {
  avgScore: number;
  ratingCount: number;
  distribution: Record<number, number>;
  employees: { name: string; department: string; score: number }[];
}

interface CategoryItem {
  id: string;
  title: string;
  concept: string;
  hasRating: boolean;
  questionOrder: number;
}

interface Category {
  name: string;
  order: number;
  majorCategory: string;
  items: CategoryItem[];
}

interface DashboardData {
  overview: OverviewData;
  categories: Category[];
  sunburstData: SunburstItem[];
  gapTop5: GapItem[];
  recentActivity: RecentActivity[];
  departmentDistribution: DepartmentItem[];
  questionScores: Record<string, QuestionScoreDetail>;
  categoryScores: CategoryScore[];
}

// === 评分颜色映射 ===
function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(200, 200, 200, ${alpha})`; // 灰色=无数据
  if (score <= 1.5) return `rgba(239, 68, 68, ${alpha})`;   // 红色=很差
  if (score <= 2.5) return `rgba(249, 115, 22, ${alpha})`;   // 橙色=较差
  if (score <= 3.5) return `rgba(234, 179, 8, ${alpha})`;    // 黄色=一般
  if (score <= 4.5) return `rgba(34, 197, 94, ${alpha})`;    // 绿色=良好
  return `rgba(16, 185, 129, ${alpha})`;                      // 深绿=优秀
}

// 大类配色
const MAJOR_COLORS: Record<string, { base: string; light: string }> = {
  '规划设计咨询': { base: '#8b5cf6', light: '#c4b5fd' },
  '技术服务': { base: '#06b6d4', light: '#67e8f9' },
  '运营运维服务': { base: '#f59e0b', light: '#fcd34d' },
};

function getMajorColor(name: string): { base: string; light: string } {
  return MAJOR_COLORS[name] || { base: '#667eea', light: '#a5b4fc' };
}

// === 旭日图配置 ===
function getSunburstOption(data: SunburstItem[]): Record<string, unknown> {
  return {
    tooltip: {
      trigger: 'item',
      formatter: (params: { name: string; data: SunburstItem; treePathInfo: { name: string }[] }) => {
        const d = params.data;
        if (d.avgScore !== undefined) {
          return `<b>${params.name}</b><br/>平均评分: ${d.avgScore > 0 ? d.avgScore + '分' : '暂无数据'}<br/>已评人数: ${d.ratingCount || 0}`;
        }
        return `<b>${params.name}</b>`;
      },
    },
    series: {
      type: 'sunburst',
      data: data.map(major => {
        const colors = getMajorColor(major.name);
        // 判断是2层还是3层结构
        const hasThreeLevels = major.children?.some(child => child.children && child.children.length > 0);

        if (!hasThreeLevels) {
          // 2层结构：大类 → 能力项
          return {
            ...major,
            itemStyle: {
              color: colors.base,
              borderColor: '#fff',
              borderWidth: 2,
            },
            children: major.children?.map(item => ({
              ...item,
              itemStyle: {
                color: getScoreColor(item.avgScore || 0, 0.85),
                borderColor: '#fff',
                borderWidth: 1,
              },
              label: {
                show: true,
                fontSize: 10,
                color: '#333',
                formatter: '{b}',
              },
            })),
          };
        }

        // 3层结构：大类 → 子类 → 能力项
        return {
          ...major,
          itemStyle: {
            color: colors.base,
            borderColor: '#fff',
            borderWidth: 2,
          },
          children: major.children?.map(sub => ({
            ...sub,
            itemStyle: {
              color: colors.light,
              borderColor: '#fff',
              borderWidth: 1,
            },
            children: sub.children?.map(item => ({
              ...item,
              itemStyle: {
                color: getScoreColor(item.avgScore || 0, 0.85),
                borderColor: '#fff',
                borderWidth: 1,
              },
              label: {
                show: true,
                fontSize: 10,
                color: '#333',
                formatter: '{b}',
              },
            })),
          })),
        };
      }),
      radius: ['12%', '90%'],
      sort: undefined,
      emphasis: {
        focus: 'ancestor',
      },
      levels: [
        {},
        {
          // 第一环 - 大类
          r0: '12%',
          r: '38%',
          label: {
            fontSize: 14,
            fontWeight: 'bold',
            color: '#fff',
          },
          itemStyle: {
            borderWidth: 2,
            borderColor: '#fff',
          },
        },
        {
          // 第二环 - 子类
          r0: '38%',
          r: '65%',
          label: {
            fontSize: 12,
            color: '#fff',
          },
          itemStyle: {
            borderWidth: 1,
            borderColor: '#fff',
          },
        },
        {
          // 第三环 - 能力项
          r0: '65%',
          r: '90%',
          label: {
            fontSize: 10,
            color: '#333',
            position: 'outside',
            padding: 3,
            silent: false,
            rotate: 'radial',
          },
          itemStyle: {
            borderWidth: 1,
            borderColor: '#fff',
          },
        },
      ],
    },
  };
}

// === 概览指标卡片 ===
function MetricCard({ label, value, unit, color }: { label: string; value: string | number; unit?: string; color: string }) {
  return (
    <div style={{
      background: '#fff',
      borderRadius: '12px',
      padding: '20px 24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
      borderLeft: `4px solid ${color}`,
      flex: '1 1 0',
      minWidth: '140px',
    }}>
      <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '8px' }}>{label}</div>
      <div style={{ fontSize: '28px', fontWeight: 700, color: color }}>
        {value}
        {unit && <span style={{ fontSize: '14px', fontWeight: 400, marginLeft: '2px' }}>{unit}</span>}
      </div>
    </div>
  );
}

// === 缺口TOP5卡片 ===
function GapTop5Card({ items }: { items: GapItem[] }) {
  return (
    <div style={{
      background: '#fff',
      borderRadius: '12px',
      padding: '20px 24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    }}>
      <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: 600, color: '#374151' }}>
        ⚠ 能力缺口 TOP5
      </h3>
      {items.length === 0 ? (
        <div style={{ color: '#9ca3af', fontSize: '14px' }}>暂无缺口数据</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map((item, i) => (
            <div key={item.questionId} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 12px',
              borderRadius: '8px',
              background: i < 2 ? 'rgba(239, 68, 68, 0.06)' : 'rgba(249, 115, 22, 0.06)',
            }}>
              <span style={{
                width: '22px',
                height: '22px',
                borderRadius: '50%',
                background: i < 2 ? '#ef4444' : '#f97316',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                {i + 1}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: 500, color: '#1f2937', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {item.title}
                </div>
                <div style={{ fontSize: '11px', color: '#9ca3af' }}>{item.category}</div>
              </div>
              <div style={{
                fontSize: '16px',
                fontWeight: 700,
                color: item.avgScore <= 1.5 ? '#ef4444' : '#f97316',
                flexShrink: 0,
              }}>
                {item.avgScore}分
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// === 最新动态卡片 ===
function RecentActivityCard({ items }: { items: RecentActivity[] }) {
  return (
    <div style={{
      background: '#fff',
      borderRadius: '12px',
      padding: '20px 24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    }}>
      <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: 600, color: '#374151' }}>
        📋 最新动态
      </h3>
      {items.length === 0 ? (
        <div style={{ color: '#9ca3af', fontSize: '14px' }}>暂无动态</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map(item => (
            <div key={item.id} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 12px',
              borderRadius: '8px',
              background: 'rgba(102, 126, 234, 0.05)',
            }}>
              <span style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#667eea',
                flexShrink: 0,
              }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', color: '#1f2937' }}>
                  <span style={{ fontWeight: 500 }}>{item.employeeName}</span>
                  <span style={{ color: '#6b7280' }}> 完成调研</span>
                </div>
                <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                  {item.department} · {item.interviewDate}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// === 大类评分概览 ===
function CategoryOverviewCard({ items }: { items: CategoryScore[] }) {
  const majorItems = items.filter(i => i.type === 'major');
  return (
    <div style={{
      background: '#fff',
      borderRadius: '12px',
      padding: '20px 24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    }}>
      <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: 600, color: '#374151' }}>
        📊 大类评分概览
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {majorItems.map(item => {
          const colors = getMajorColor(item.name);
          const pct = (item.avgScore / 5) * 100;
          return (
            <div key={item.name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontSize: '13px', fontWeight: 500, color: '#374151' }}>{item.name}</span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: colors.base }}>{item.avgScore}分</span>
              </div>
              <div style={{
                height: '8px',
                borderRadius: '4px',
                background: '#f3f4f6',
                overflow: 'hidden',
              }}>
                <div style={{
                  height: '100%',
                  width: `${pct}%`,
                  borderRadius: '4px',
                  background: `linear-gradient(90deg, ${colors.light}, ${colors.base})`,
                  transition: 'width 0.6s ease',
                }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// === 主页面 ===
export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) {
      setData(res.data);
    } else {
      setError(res.error || '加载失败');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // 旭日图点击事件
  const handleSunburstClick = useCallback((params: { data: SunburstItem }) => {
    if (params.data?.questionId) {
      setSelectedQuestionId(params.data.questionId);
    }
  }, []);

  // 加载状态
  if (loading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        color: '#6b7280',
        fontSize: '16px',
      }}>
        加载中...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        gap: '16px',
      }}>
        <div style={{ color: '#ef4444', fontSize: '16px' }}>{error || '数据为空'}</div>
        <button
          onClick={loadDashboard}
          style={{
            padding: '8px 20px',
            borderRadius: '8px',
            border: 'none',
            background: 'linear-gradient(135deg, #667eea, #764ba2)',
            color: '#fff',
            cursor: 'pointer',
            fontSize: '14px',
          }}
        >
          重试
        </button>
      </div>
    );
  }

  const { overview, sunburstData, gapTop5, recentActivity, categoryScores, questionScores, categories } = data;

  return (
    <div style={{
      minHeight: 'calc(100vh - 56px)',
      background: '#f8f9fb',
      padding: '24px',
      position: 'relative',
    }}>
      {/* 概览指标 */}
      <div style={{
        display: 'flex',
        gap: '16px',
        marginBottom: '24px',
        flexWrap: 'wrap',
      }}>
        <MetricCard label="已调研员工" value={overview.totalInterviewed} unit="人" color="#667eea" />
        <MetricCard label="团队平均分" value={overview.avgScore} unit="/5" color="#06b6d4" />
        <MetricCard label="能力缺口" value={overview.gapCount} unit="项" color="#ef4444" />
        <MetricCard label="未覆盖能力" value={overview.uncoveredCount} unit="项" color="#f97316" />
        <MetricCard label="能力项总数" value={overview.totalCapabilities} unit="项" color="#8b5cf6" />
      </div>

      {/* 旭日图 */}
      <div style={{
        background: '#fff',
        borderRadius: '12px',
        padding: '24px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        marginBottom: '24px',
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px',
        }}>
          <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 600, color: '#1f2937' }}>
            技术能力全景图
          </h2>
          <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: '#6b7280' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', background: getScoreColor(5), display: 'inline-block' }} />
              优秀(4-5)
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', background: getScoreColor(3), display: 'inline-block' }} />
              一般(2-3)
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', background: getScoreColor(1), display: 'inline-block' }} />
              较差(1-2)
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', background: getScoreColor(0), display: 'inline-block' }} />
              暂无数据
            </span>
          </div>
        </div>
        <ReactECharts
          option={getSunburstOption(sunburstData)}
          style={{ height: '460px' }}
          onEvents={{ click: handleSunburstClick }}
          opts={{ renderer: 'canvas' }}
        />
      </div>

      {/* 下方三栏 */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: '24px',
      }}>
        <CategoryOverviewCard items={categoryScores} />
        <GapTop5Card items={gapTop5} />
        <RecentActivityCard items={recentActivity} />
      </div>

      {/* 能力项详情面板（侧边栏） */}
      <CapabilityDetailPanel
        questionId={selectedQuestionId}
        scores={selectedQuestionId ? questionScores[selectedQuestionId] : undefined}
        categories={categories}
        onClose={() => setSelectedQuestionId(null)}
      />
    </div>
  );
}
