'use client';

import { useState, useEffect } from 'react';
import { RATING_DESCRIPTIONS } from '@/lib/types';
import { request } from '@/lib/api';

interface QuestionScoreDetail {
  companyScore: number;
  ratingCount: number;
  distribution: Record<number, number>;
  employees: { name: string; department: string; score: number }[];
}

interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

interface RelatedExpert {
  id: string;
  name: string;
  organization: string | null;
  title: string | null;
  score: number;
}

interface RelatedVendor {
  id: string;
  company_name: string;
  score: number;
}

interface CapabilityDetailPanelProps {
  questionId: string | null;
  scores?: QuestionScoreDetail;
  categories: Category[];
  onClose: () => void;
}

function getScoreColor(score: number): string {
  if (score === 0) return '#64748b';
  if (score <= 1.5) return '#ef4444';
  if (score <= 2.5) return '#f97316';
  if (score <= 3.5) return '#eab308';
  if (score <= 4.5) return '#22c55e';
  return '#06b6d4';
}

export function CapabilityDetailPanel({
  questionId,
  scores,
  categories,
  onClose,
}: CapabilityDetailPanelProps) {
  const [relatedExperts, setRelatedExperts] = useState<RelatedExpert[]>([]);
  const [relatedVendors, setRelatedVendors] = useState<RelatedVendor[]>([]);

  // 当 questionId 变化时，获取关联的专家和供应商
  useEffect(() => {
    if (!questionId) {
      setRelatedExperts([]);
      setRelatedVendors([]);
      return;
    }
    async function fetchRelated() {
      const qId = questionId; // 闭包内引用，确保非null
      if (!qId) return;
      try {
        const [expRes, venRes] = await Promise.all([
          request<Array<Record<string, unknown>>>('/experts'),
          request<Array<Record<string, unknown>>>('/vendors'),
        ]);
        if (expRes.success && expRes.data) {
          const filtered = expRes.data
            .filter(e => {
              const ratings = e.ratings as Record<string, number> | undefined;
              return ratings && ratings[qId] !== undefined;
            })
            .map(e => ({
              id: e.id as string,
              name: e.name as string,
              organization: (e.organization as string | null) || null,
              title: (e.title as string | null) || null,
              score: (e.ratings as Record<string, number>)[qId],
            }))
            .sort((a, b) => b.score - a.score);
          setRelatedExperts(filtered);
        }
        if (venRes.success && venRes.data) {
          const filtered = venRes.data
            .filter(v => {
              const ratings = v.ratings as Record<string, number> | undefined;
              return ratings && ratings[qId] !== undefined;
            })
            .map(v => ({
              id: v.id as string,
              company_name: v.company_name as string,
              score: (v.ratings as Record<string, number>)[qId],
            }))
            .sort((a, b) => b.score - a.score);
          setRelatedVendors(filtered);
        }
      } catch {
        // 静默失败
      }
    }
    fetchRelated();
  }, [questionId]);

  if (!questionId) return null;

  let questionInfo: CategoryItem | null = null;
  let categoryName = '';
  let majorName = '';
  for (const cat of categories) {
    const found = cat.items.find(i => i.id === questionId);
    if (found) {
      questionInfo = found;
      categoryName = cat.name;
      majorName = cat.majorCategory;
      break;
    }
  }

  if (!questionInfo) return null;

  return (
    <>
      {/* 遮罩 */}
      <div onClick={onClose} style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(0,0,0,0.4)', zIndex: 199,
      }} />
      {/* 面板 */}
      <div style={{
        position: 'fixed', top: 0, right: 0, width: 400, height: '100vh',
        background: '#1e293b', borderLeft: '1px solid rgba(148,163,184,0.15)',
        boxShadow: '-8px 0 30px rgba(0,0,0,0.3)', zIndex: 200,
        display: 'flex', flexDirection: 'column',
        animation: 'slideInRight 0.25s ease-out',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid rgba(148,163,184,0.12)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
        }}>
          <div>
            <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase' }}>
              {majorName} · {categoryName}
            </div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: '#f1f5f9' }}>
              {questionInfo.title}
            </h3>
          </div>
          <button onClick={onClose} style={{
            width: 28, height: 28, borderRadius: 6, border: 'none', background: 'rgba(148,163,184,0.1)',
            cursor: 'pointer', fontSize: 16, color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>×</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px' }}>
          {/* 概念说明 */}
          {questionInfo.concept && (
            <div style={{
              background: 'rgba(34,211,238,0.06)', border: '1px solid rgba(34,211,238,0.12)',
              borderRadius: 8, padding: '12px', marginBottom: 16,
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#22d3ee', marginBottom: 4 }}>概念说明</div>
              <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>{questionInfo.concept}</div>
            </div>
          )}

          {scores && scores.ratingCount > 0 ? (
            <>
              {/* 评分概览 */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16,
                padding: '14px', background: 'rgba(15,23,42,0.6)', borderRadius: 8,
              }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: `linear-gradient(135deg, ${getScoreColor(scores.companyScore)}, ${getScoreColor(scores.companyScore)}99)`,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  color: '#fff', flexShrink: 0,
                }}>
                  <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1 }}>{scores.companyScore}</span>
                  <span style={{ fontSize: 9, opacity: 0.8 }}>满分5</span>
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: getScoreColor(scores.companyScore) }}>
                    {scores.companyScore >= 4.5 ? '专家级' : scores.companyScore >= 3.5 ? '熟练级' : scores.companyScore >= 2.5 ? '应用级' : scores.companyScore >= 1.5 ? '了解级' : '未知'}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>共 {scores.ratingCount} 人评分</div>
                </div>
              </div>

              {/* 评分分布 */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 10 }}>评分分布</div>
                {[5, 4, 3, 2, 1].map(level => {
                  const count = scores.distribution[level] || 0;
                  const pct = scores.ratingCount > 0 ? (count / scores.ratingCount) * 100 : 0;
                  return (
                    <div key={level} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: '#64748b', width: 28, flexShrink: 0 }}>{level}分</span>
                      <div style={{ flex: 1, height: 4, background: 'rgba(148,163,184,0.1)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${pct}%`, background: getScoreColor(level), borderRadius: 2, transition: 'width 0.4s ease' }} />
                      </div>
                      <span style={{ fontSize: 11, color: '#64748b', width: 20, textAlign: 'right', flexShrink: 0 }}>{count}</span>
                    </div>
                  );
                })}
              </div>

              {/* 评分标准 */}
              <div style={{ background: 'rgba(15,23,42,0.6)', borderRadius: 8, padding: '10px 12px', marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginBottom: 6 }}>评分标准</div>
                {[5, 4, 3, 2, 1].map(level => (
                  <div key={level} style={{ display: 'flex', gap: 6, marginBottom: 2 }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: getScoreColor(level), width: 12, flexShrink: 0 }}>{level}</span>
                    <span style={{ fontSize: 10, color: '#64748b' }}>{RATING_DESCRIPTIONS[level]}</span>
                  </div>
                ))}
              </div>

              {/* 员工列表 */}
              {scores.employees.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>已评员工</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {scores.employees.sort((a, b) => b.score - a.score).map((emp, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '6px 10px', borderRadius: 6, background: 'rgba(15,23,42,0.5)',
                      }}>
                        <div style={{
                          width: 24, height: 24, borderRadius: '50%',
                          background: 'linear-gradient(135deg,#667eea,#764ba2)',
                          color: '#fff', fontSize: 10, fontWeight: 600,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>{emp.name.charAt(0)}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{emp.name}</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>{emp.department}</div>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(emp.score), flexShrink: 0 }}>{emp.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* 专家列表 */}
              {relatedExperts.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>
                    🎓 外部专家 ({relatedExperts.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {relatedExperts.map(exp => (
                      <div key={exp.id} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '6px 10px', borderRadius: 6, background: 'rgba(15,23,42,0.5)',
                      }}>
                        <div style={{
                          width: 24, height: 24, borderRadius: '50%',
                          background: 'linear-gradient(135deg,#22d3ee,#06b6d4)',
                          color: '#fff', fontSize: 10, fontWeight: 600,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>{exp.name.charAt(0)}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{exp.name}</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>
                            {exp.organization || '—'}{exp.title ? ` · ${exp.title}` : ''}
                          </div>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(exp.score), flexShrink: 0 }}>{exp.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 供应商列表 */}
              {relatedVendors.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>
                    🏢 供应商 ({relatedVendors.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {relatedVendors.map(ven => (
                      <div key={ven.id} style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '6px 10px', borderRadius: 6, background: 'rgba(15,23,42,0.5)',
                      }}>
                        <div style={{
                          width: 24, height: 24, borderRadius: 6,
                          background: 'linear-gradient(135deg,#f59e0b,#d97706)',
                          color: '#fff', fontSize: 10, fontWeight: 600,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>{ven.company_name.charAt(0)}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0' }}>{ven.company_name}</div>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 700, color: getScoreColor(ven.score), flexShrink: 0 }}>{ven.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b' }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>📊</div>
              <div style={{ fontSize: 13 }}>暂无评分数据</div>
              <div style={{ fontSize: 11, marginTop: 4 }}>完成员工访谈后即可查看</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
