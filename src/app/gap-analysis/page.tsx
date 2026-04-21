'use client';

import { useState, useEffect, useCallback } from 'react';
import { request } from '@/lib/api';
import { RATING_DESCRIPTIONS } from '@/lib/types';

// === 类型定义 ===
interface GapItem {
  questionId: string;
  title: string;
  category: string;
  avgScore: number;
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
  items: CategoryItem[];
}

interface DashboardData {
  overview: { totalInterviewed: number; avgScore: number; gapCount: number; uncoveredCount: number; totalCapabilities: number };
  categories: Category[];
  questionScores: Record<string, QuestionScoreDetail>;
  categoryScores: CategoryScore[];
}

function getScoreColor(score: number): string {
  if (score === 0) return '#9ca3af';
  if (score <= 1.5) return '#ef4444';
  if (score <= 2.5) return '#f97316';
  if (score <= 3.5) return '#eab308';
  if (score <= 4.5) return '#22c55e';
  return '#10b981';
}

function getActionSuggestion(avgScore: number): { text: string; type: string } {
  if (avgScore <= 1.5) return { text: '建议：引入外部专家或采购供应商能力', type: 'critical' };
  if (avgScore <= 2) return { text: '建议：内部重点培养 + 外部支持', type: 'warning' };
  return { text: '建议：持续内部培训提升', type: 'info' };
}

export default function GapAnalysisPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await request<DashboardData>('/dashboard');
    if (res.success && res.data) {
      setData(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#6b7280' }}>
        加载中...
      </div>
    );
  }

  if (!data) return null;

  const { categories, questionScores, categoryScores } = data;

  // 计算所有缺口和未覆盖项
  const gapItems: GapItem[] = [];
  const uncoveredItems: GapItem[] = [];

  for (const cat of categories) {
    for (const item of cat.items) {
      const score = questionScores[item.id];
      if (score && score.ratingCount > 0) {
        if (score.avgScore < 3) {
          gapItems.push({
            questionId: item.id,
            title: item.title,
            category: cat.name,
            avgScore: score.avgScore,
            count: score.ratingCount,
          });
        }
      } else {
        uncoveredItems.push({
          questionId: item.id,
          title: item.title,
          category: cat.name,
          avgScore: 0,
          count: 0,
        });
      }
    }
  }

  gapItems.sort((a, b) => a.avgScore - b.avgScore);

  // 按分类筛选
  const majorCategories = categoryScores.filter(c => c.type === 'major').map(c => c.name);
  const filteredGaps = filterCategory === 'all'
    ? gapItems
    : gapItems.filter(g => g.category === filterCategory);
  const filteredUncovered = filterCategory === 'all'
    ? uncoveredItems
    : uncoveredItems.filter(g => g.category === filterCategory);

  return (
    <div style={{ minHeight: 'calc(100vh - 56px)', background: '#f8f9fb', padding: '24px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* 页面标题 */}
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#1f2937', margin: '0 0 8px 0' }}>
            能力缺口分析
          </h1>
          <p style={{ fontSize: '14px', color: '#6b7280', margin: 0 }}>
            识别平均评分低于应用级（3分）的能力项和尚未覆盖的能力项，为能力建设提供决策依据
          </p>
        </div>

        {/* 统计卡片 */}
        <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
          <div style={{
            flex: 1,
            background: '#fff',
            borderRadius: '12px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
            borderLeft: '4px solid #ef4444',
          }}>
            <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '6px' }}>能力缺口</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color: '#ef4444' }}>{gapItems.length}</div>
            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>平均分 &lt; 3分</div>
          </div>
          <div style={{
            flex: 1,
            background: '#fff',
            borderRadius: '12px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
            borderLeft: '4px solid #f97316',
          }}>
            <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '6px' }}>未覆盖能力</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color: '#f97316' }}>{uncoveredItems.length}</div>
            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>尚无评分数据</div>
          </div>
          <div style={{
            flex: 1,
            background: '#fff',
            borderRadius: '12px',
            padding: '20px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
            borderLeft: '4px solid #22c55e',
          }}>
            <div style={{ fontSize: '13px', color: '#6b7280', marginBottom: '6px' }}>达标能力</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color: '#22c55e' }}>
              {data.overview.totalCapabilities - gapItems.length - uncoveredItems.length}
            </div>
            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>平均分 ≥ 3分</div>
          </div>
        </div>

        {/* 筛选栏 */}
        <div style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '20px',
          flexWrap: 'wrap',
        }}>
          <button
            onClick={() => setFilterCategory('all')}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: 'none',
              fontSize: '13px',
              cursor: 'pointer',
              background: filterCategory === 'all' ? '#667eea' : '#fff',
              color: filterCategory === 'all' ? '#fff' : '#6b7280',
              boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
            }}
          >
            全部
          </button>
          {majorCategories.map(cat => (
            <button
              key={cat}
              onClick={() => setFilterCategory(cat)}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '13px',
                cursor: 'pointer',
                background: filterCategory === cat ? '#667eea' : '#fff',
                color: filterCategory === cat ? '#fff' : '#6b7280',
                boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* 缺口列表 */}
        {filteredGaps.length > 0 && (
          <div style={{
            background: '#fff',
            borderRadius: '12px',
            padding: '24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
            marginBottom: '24px',
          }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 600, color: '#ef4444' }}>
              ⚠ 能力缺口（{filteredGaps.length}项）
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredGaps.map((item, i) => {
                const suggestion = getActionSuggestion(item.avgScore);
                return (
                  <div key={item.questionId} style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '14px 16px',
                    borderRadius: '10px',
                    background: i < 3 ? 'rgba(239, 68, 68, 0.04)' : '#f8f9fb',
                    border: `1px solid ${i < 3 ? 'rgba(239, 68, 68, 0.15)' : 'transparent'}`,
                  }}>
                    <div style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      background: getScoreColor(item.avgScore),
                      color: '#fff',
                      fontSize: '12px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      {i + 1}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                        <span style={{ fontSize: '14px', fontWeight: 500, color: '#1f2937' }}>{item.title}</span>
                        <span style={{
                          fontSize: '10px',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: 'rgba(139, 92, 246, 0.1)',
                          color: '#8b5cf6',
                        }}>
                          {item.category}
                        </span>
                      </div>
                      <div style={{
                        fontSize: '12px',
                        color: suggestion.type === 'critical' ? '#ef4444' : suggestion.type === 'warning' ? '#f97316' : '#06b6d4',
                      }}>
                        {suggestion.text}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: '18px', fontWeight: 700, color: getScoreColor(item.avgScore) }}>
                        {item.avgScore}分
                      </div>
                      <div style={{ fontSize: '11px', color: '#9ca3af' }}>{item.count}人评分</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 未覆盖列表 */}
        {filteredUncovered.length > 0 && (
          <div style={{
            background: '#fff',
            borderRadius: '12px',
            padding: '24px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
          }}>
            <h2 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: 600, color: '#f97316' }}>
              🔍 未覆盖能力（{filteredUncovered.length}项）
            </h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '8px',
            }}>
              {filteredUncovered.map(item => (
                <div key={item.questionId} style={{
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: '#f8f9fb',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}>
                  <span style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: '#9ca3af',
                    flexShrink: 0,
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: '#374151', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>{item.category}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 空状态 */}
        {filteredGaps.length === 0 && filteredUncovered.length === 0 && (
          <div style={{
            textAlign: 'center',
            padding: '60px 0',
            background: '#fff',
            borderRadius: '12px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
          }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>🎉</div>
            <div style={{ fontSize: '16px', color: '#22c55e', fontWeight: 500 }}>所有能力项均达标！</div>
            <div style={{ fontSize: '13px', color: '#9ca3af', marginTop: '4px' }}>没有低于3分的缺口项</div>
          </div>
        )}

        {/* 评分标准说明 */}
        <div style={{
          background: '#fff',
          borderRadius: '12px',
          padding: '20px 24px',
          marginTop: '24px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 600, color: '#374151' }}>评分标准</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: '6px' }}>
            {[5, 4, 3, 2, 1].map(level => (
              <div key={level} style={{ display: 'flex', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: getScoreColor(level), width: '16px', flexShrink: 0 }}>{level}</span>
                <span style={{ fontSize: '12px', color: '#6b7280' }}>{RATING_DESCRIPTIONS[level]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
