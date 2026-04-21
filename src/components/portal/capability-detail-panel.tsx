'use client';

import { RATING_DESCRIPTIONS } from '@/lib/types';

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

interface CapabilityDetailPanelProps {
  questionId: string | null;
  scores?: QuestionScoreDetail;
  categories: Category[];
  onClose: () => void;
}

function getScoreLabel(score: number): string {
  if (score >= 4.5) return '优秀';
  if (score >= 3.5) return '良好';
  if (score >= 2.5) return '一般';
  if (score >= 1.5) return '较弱';
  return '未知';
}

function getScoreColor(score: number): string {
  if (score === 0) return '#9ca3af';
  if (score <= 1.5) return '#ef4444';
  if (score <= 2.5) return '#f97316';
  if (score <= 3.5) return '#eab308';
  if (score <= 4.5) return '#22c55e';
  return '#10b981';
}

export function CapabilityDetailPanel({
  questionId,
  scores,
  categories,
  onClose,
}: CapabilityDetailPanelProps) {
  if (!questionId) return null;

  // 查找问题信息
  let questionInfo: CategoryItem | null = null;
  let categoryName = '';
  for (const cat of categories) {
    const found = cat.items.find(i => i.id === questionId);
    if (found) {
      questionInfo = found;
      categoryName = cat.name;
      break;
    }
  }

  if (!questionInfo) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      right: 0,
      width: '420px',
      height: '100vh',
      background: '#fff',
      boxShadow: '-4px 0 20px rgba(0,0,0,0.12)',
      zIndex: 200,
      display: 'flex',
      flexDirection: 'column',
      animation: 'slideInRight 0.25s ease-out',
    }}>
      {/* Header */}
      <div style={{
        padding: '20px 24px',
        borderBottom: '1px solid #f3f4f6',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
      }}>
        <div>
          <div style={{ fontSize: '11px', color: '#8b5cf6', fontWeight: 600, marginBottom: '4px', textTransform: 'uppercase' }}>
            {categoryName}
          </div>
          <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 600, color: '#1f2937' }}>
            {questionInfo.title}
          </h3>
        </div>
        <button
          onClick={onClose}
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            border: 'none',
            background: '#f3f4f6',
            cursor: 'pointer',
            fontSize: '18px',
            color: '#6b7280',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          ×
        </button>
      </div>

      {/* Body */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        padding: '24px',
      }}>
        {/* 概念说明 */}
        {questionInfo.concept && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(6,182,212,0.08), rgba(236,72,153,0.08))',
            borderRadius: '10px',
            padding: '16px',
            marginBottom: '20px',
          }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#06b6d4', marginBottom: '6px' }}>概念说明</div>
            <div style={{ fontSize: '13px', color: '#374151', lineHeight: 1.6 }}>{questionInfo.concept}</div>
          </div>
        )}

        {/* 评分概览 */}
        {scores && scores.ratingCount > 0 ? (
          <>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '20px',
              padding: '16px',
              background: '#f8f9fb',
              borderRadius: '10px',
            }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                background: `linear-gradient(135deg, ${getScoreColor(scores.avgScore)}, ${getScoreColor(scores.avgScore)}cc)`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                flexShrink: 0,
              }}>
                <span style={{ fontSize: '22px', fontWeight: 700, lineHeight: 1 }}>{scores.avgScore}</span>
                <span style={{ fontSize: '10px', opacity: 0.9 }}>满分5</span>
              </div>
              <div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: getScoreColor(scores.avgScore) }}>
                  {getScoreLabel(scores.avgScore)}
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                  共 {scores.ratingCount} 人评分
                </div>
              </div>
            </div>

            {/* 评分分布 */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '12px' }}>评分分布</div>
              {[5, 4, 3, 2, 1].map(level => {
                const count = scores.distribution[level] || 0;
                const pct = scores.ratingCount > 0 ? (count / scores.ratingCount) * 100 : 0;
                return (
                  <div key={level} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', color: '#6b7280', width: '48px', flexShrink: 0 }}>{level}分</span>
                    <div style={{ flex: 1, height: '6px', background: '#f3f4f6', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: getScoreColor(level),
                        borderRadius: '3px',
                        transition: 'width 0.4s ease',
                      }} />
                    </div>
                    <span style={{ fontSize: '12px', color: '#9ca3af', width: '24px', textAlign: 'right', flexShrink: 0 }}>
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 评分标准 */}
            <div style={{
              background: '#f8f9fb',
              borderRadius: '10px',
              padding: '14px',
              marginBottom: '20px',
            }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#6b7280', marginBottom: '8px' }}>评分标准</div>
              {[5, 4, 3, 2, 1].map(level => (
                <div key={level} style={{ display: 'flex', gap: '6px', marginBottom: '4px' }}>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: getScoreColor(level),
                    width: '14px',
                    flexShrink: 0,
                  }}>{level}</span>
                  <span style={{ fontSize: '11px', color: '#6b7280' }}>{RATING_DESCRIPTIONS[level]}</span>
                </div>
              ))}
            </div>

            {/* 员工列表 */}
            {scores.employees.length > 0 && (
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '10px' }}>已评员工</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {scores.employees
                    .sort((a, b) => b.score - a.score)
                    .map((emp, i) => (
                      <div key={i} style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#f8f9fb',
                      }}>
                        <div style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #667eea, #764ba2)',
                          color: '#fff',
                          fontSize: '12px',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}>
                          {emp.name.charAt(0)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 500, color: '#1f2937' }}>{emp.name}</div>
                          <div style={{ fontSize: '11px', color: '#9ca3af' }}>{emp.department}</div>
                        </div>
                        <span style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: getScoreColor(emp.score),
                          flexShrink: 0,
                        }}>
                          {emp.score}分
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{
            textAlign: 'center',
            padding: '40px 0',
            color: '#9ca3af',
          }}>
            <div style={{ fontSize: '40px', marginBottom: '12px' }}>📊</div>
            <div style={{ fontSize: '14px' }}>暂无评分数据</div>
            <div style={{ fontSize: '12px', marginTop: '4px' }}>完成员工访谈后即可查看</div>
          </div>
        )}
      </div>
    </div>
  );
}
