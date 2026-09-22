'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { RATING_DESCRIPTIONS } from '@/lib/types';
import { request } from '@/lib/api';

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
  // 首屏使用 lite 模式，scores.employees/experts/vendors 为空
  // 打开面板时若数据缺失，按需拉取完整详情
  const [localScores, setLocalScores] = useState<{
    employees: { name: string; department: string; score: number }[];
    experts: { name: string; organization: string | null; score: number }[];
    vendors: { company_name: string; score: number }[];
  }>({ employees: [], experts: [], vendors: [] });

  // 当前展示的列表：优先用 scores 中的，否则用本地补全数据
  const hasScoresList = (scores?.employees?.length ?? 0) > 0;
  const hasExpertList = (scores?.experts?.length ?? 0) > 0;
  const hasVendorList = (scores?.vendors?.length ?? 0) > 0;
  const relatedEmployees = hasScoresList ? scores!.employees : localScores.employees;
  const relatedExperts = hasExpertList ? scores!.experts : localScores.experts;
  const relatedVendors = hasVendorList ? scores!.vendors : localScores.vendors;

  // 知识库相关状态
  const [capabilityDesc, setCapabilityDesc] = useState<{
    description: string; level_definitions: Record<string, string>; key_technologies: string; typical_cases: string;
  } | null>(null);
  const [relatedDocs, setRelatedDocs] = useState<Array<{
    id: string; title: string; doc_type: string; updated_at: string;
  }>>([]);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);

  // 获取能力说明和关联文档
  const fetchKnowledge = useCallback(async (qId: string) => {
    setKnowledgeLoading(true);
    try {
      const [descRes, docsRes] = await Promise.all([
        request<Array<{ description: string; level_definitions: Record<string, string>; key_technologies: string; typical_cases: string }>>(`/capability-descriptions?question_id=${qId}`),
        request<Array<{ id: string; title: string; doc_type: string; updated_at: string }>>(`/knowledge-docs?capability_id=${qId}`),
      ]);
      if (descRes.success && descRes.data && descRes.data.length > 0) {
        setCapabilityDesc(descRes.data[0]);
      } else {
        setCapabilityDesc(null);
      }
      if (docsRes.success && docsRes.data) {
        setRelatedDocs(docsRes.data);
      } else {
        setRelatedDocs([]);
      }
    } catch {
      setCapabilityDesc(null);
      setRelatedDocs([]);
    } finally {
      setKnowledgeLoading(false);
    }
  }, []);

  // 按需加载完整评分详情（lite 模式数据缺失时）
  const fetchLocalScores = useCallback(async (qId: string) => {
    try {
      const res = await request<{
        employees: { name: string; department: string; score: number }[];
        experts: { name: string; organization: string | null; score: number }[];
        vendors: { company_name: string; score: number }[];
      }>(`/dashboard/questions/${qId}`);
      if (res.success && res.data) {
        setLocalScores({
          employees: res.data.employees || [],
          experts: res.data.experts || [],
          vendors: res.data.vendors || [],
        });
      }
    } catch {
      // 忽略失败
    }
  }, []);

  // 仅在 questionId 变化时触发
  useEffect(() => {
    if (!questionId) {
      setCapabilityDesc(null);
      setRelatedDocs([]);
      setLocalScores({ employees: [], experts: [], vendors: [] });
      return;
    }
    fetchKnowledge(questionId);
    // 仅在数据缺失时按需加载
    if (!scores || (!hasScoresList && !hasExpertList && !hasVendorList)) {
      fetchLocalScores(questionId);
    } else {
      setLocalScores({ employees: [], experts: [], vendors: [] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

          {scores && scores.companyScore > 0 ? (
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
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {[
                      scores.ratingCount > 0 ? `${scores.ratingCount}名员工` : '',
                      (scores.expertRatingCount || 0) > 0 ? `${scores.expertRatingCount}名专家` : '',
                      (scores.vendorRatingCount || 0) > 0 ? `${scores.vendorRatingCount}家供应商` : '',
                    ].filter(Boolean).join(' · ')}
                  </div>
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
                    {relatedExperts.sort((a, b) => b.score - a.score).map((exp, i) => (
                      <div key={`expert-${i}`} style={{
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
                            {exp.organization || '—'}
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
                    {relatedVendors.sort((a, b) => b.score - a.score).map((ven, i) => (
                      <div key={`vendor-${i}`} style={{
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

              {/* 知识库：能力说明 + 关联文档 */}
              <div style={{ marginTop: 20, borderTop: '1px solid rgba(148,163,184,0.12)', paddingTop: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  📚 知识库
                </div>
                {knowledgeLoading ? (
                  <div style={{ fontSize: 11, color: '#64748b', textAlign: 'center', padding: '12px 0' }}>加载中...</div>
                ) : (
                  <>
                    {/* 能力说明 */}
                    {capabilityDesc ? (
                      <div style={{
                        background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.12)',
                        borderRadius: 8, padding: '10px 12px', marginBottom: 10,
                      }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#60a5fa', marginBottom: 4 }}>能力说明</div>
                        <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6, marginBottom: 8 }}>{capabilityDesc.description}</div>
                        {capabilityDesc.key_technologies && (
                          <div style={{ marginBottom: 6 }}>
                            <span style={{ fontSize: 10, color: '#64748b', marginRight: 4 }}>关键技术:</span>
                            {capabilityDesc.key_technologies.split(/[,，、]/).filter(Boolean).map((tech, i) => (
                              <span key={i} style={{
                                display: 'inline-block', fontSize: 10, color: '#93c5fd',
                                background: 'rgba(59,130,246,0.1)', borderRadius: 4,
                                padding: '1px 6px', marginRight: 4, marginBottom: 2,
                              }}>{tech.trim()}</span>
                            ))}
                          </div>
                        )}
                        {capabilityDesc.level_definitions && Object.keys(capabilityDesc.level_definitions).length > 0 && (
                          <div>
                            <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>评分等级:</div>
                            {[5, 4, 3, 2, 1].map(level => {
                              const def = capabilityDesc.level_definitions[String(level)];
                              if (!def) return null;
                              return (
                                <div key={level} style={{ display: 'flex', gap: 6, marginBottom: 2 }}>
                                  <span style={{ fontSize: 10, fontWeight: 700, color: getScoreColor(level), width: 12, flexShrink: 0 }}>{level}</span>
                                  <span style={{ fontSize: 10, color: '#94a3b8' }}>{def}</span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{
                        background: 'rgba(148,163,184,0.04)', border: '1px dashed rgba(148,163,184,0.15)',
                        borderRadius: 8, padding: '10px 12px', marginBottom: 10, textAlign: 'center',
                      }}>
                        <div style={{ fontSize: 11, color: '#64748b' }}>暂无能力说明</div>
                        <a href={`/knowledge?view=description-edit&qid=${questionId}`} style={{ fontSize: 10, color: '#60a5fa', textDecoration: 'none' }}>前往编辑 →</a>
                      </div>
                    )}
                    {/* 关联文档 */}
                    {relatedDocs.length > 0 ? (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>关联文档 ({relatedDocs.length})</div>
                        {relatedDocs.slice(0, 5).map(doc => (
                          <a key={doc.id} href={`/knowledge?view=doc-view&docId=${doc.id}`}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 8,
                              padding: '6px 10px', borderRadius: 6, background: 'rgba(15,23,42,0.5)',
                              textDecoration: 'none', marginBottom: 4,
                            }}>
                            <span style={{ fontSize: 13 }}>{doc.doc_type === 'wiki' ? '📝' : doc.doc_type === 'link' ? '🔗' : doc.doc_type === 'extracted' ? '📄' : '📁'}</span>
                            <span style={{ flex: 1, fontSize: 12, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.title}</span>
                          </a>
                        ))}
                        {relatedDocs.length > 5 && (
                          <a href={`/knowledge?capability_id=${questionId}`} style={{ fontSize: 10, color: '#60a5fa', textDecoration: 'none', display: 'block', textAlign: 'center', marginTop: 4 }}>
                            查看全部 {relatedDocs.length} 篇 →
                          </a>
                        )}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '8px 0' }}>
                        <span style={{ fontSize: 11, color: '#64748b' }}>暂无关联文档</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b' }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>📊</div>
              <div style={{ fontSize: 13 }}>暂无评分数据</div>
              <div style={{ fontSize: 11, marginTop: 4 }}>完成员工访谈后即可查看</div>
            </div>
          )}

          {/* 知识库区域 - 无评分时也展示 */}
          {!scores || scores.companyScore === 0 ? (
            <div style={{ marginTop: 20, borderTop: '1px solid rgba(148,163,184,0.12)', paddingTop: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                📚 知识库
              </div>
              {knowledgeLoading ? (
                <div style={{ fontSize: 11, color: '#64748b', textAlign: 'center', padding: '12px 0' }}>加载中...</div>
              ) : (
                <>
                  {capabilityDesc ? (
                    <div style={{
                      background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.12)',
                      borderRadius: 8, padding: '10px 12px', marginBottom: 10,
                    }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: '#60a5fa', marginBottom: 4 }}>能力说明</div>
                      <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6, marginBottom: 8 }}>{capabilityDesc.description}</div>
                      {capabilityDesc.key_technologies && (
                        <div>
                          <span style={{ fontSize: 10, color: '#64748b', marginRight: 4 }}>关键技术:</span>
                          {capabilityDesc.key_technologies.split(/[,，、]/).filter(Boolean).map((tech, i) => (
                            <span key={i} style={{
                              display: 'inline-block', fontSize: 10, color: '#93c5fd',
                              background: 'rgba(59,130,246,0.1)', borderRadius: 4,
                              padding: '1px 6px', marginRight: 4, marginBottom: 2,
                            }}>{tech.trim()}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{
                      background: 'rgba(148,163,184,0.04)', border: '1px dashed rgba(148,163,184,0.15)',
                      borderRadius: 8, padding: '10px 12px', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 11, color: '#64748b' }}>暂无能力说明</div>
                      <a href={`/knowledge?view=description-edit&qid=${questionId}`} style={{ fontSize: 10, color: '#60a5fa', textDecoration: 'none' }}>前往编辑 →</a>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
