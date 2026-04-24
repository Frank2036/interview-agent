'use client';

import { useState, useEffect, useCallback } from 'react';
import { request } from '@/lib/api';

// === 类型 ===
interface Expert {
  id: string;
  name: string;
  organization: string | null;
  title: string | null;
  field: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  ratings: Record<string, number>;
  tags: string[];
  project_experience: string | null;
  description: string | null;
  security_level: string;
  created_at: string;
  updated_at: string;
}

interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

// === 颜色 ===
function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(6,182,212,${alpha})`;
}

const SCORE_LABELS: Record<number, string> = { 5: '资深', 4: '专家', 3: '应用', 2: '参与', 1: '了解' };

// === 表单初始值 ===
const EMPTY_FORM = {
  name: '', organization: '', title: '', field: '',
  contact_phone: '', contact_email: '', project_experience: '', description: '',
  security_level: 'internal' as string,
};

export function ExpertTab({ categories }: { categories: Category[] }) {
  const [experts, setExperts] = useState<Expert[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingExpert, setEditingExpert] = useState<Expert | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedRatings, setSelectedRatings] = useState<Record<string, number | null>>({});
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [selectedExpert, setSelectedExpert] = useState<Expert | null>(null);
  const [saving, setSaving] = useState(false);

  const loadExperts = useCallback(async () => {
    setLoading(true);
    const params = keyword ? `?keyword=${encodeURIComponent(keyword)}` : '';
    const res = await request<Expert[]>(`/experts${params}`);
    if (res.success && res.data) setExperts(res.data);
    setLoading(false);
  }, [keyword]);

  useEffect(() => { loadExperts(); }, [loadExperts]);

  // 打开新增表单
  function openAddForm() {
    setEditingExpert(null);
    setForm(EMPTY_FORM);
    setSelectedRatings({});
    setTags([]);
    setTagInput('');
    setShowForm(true);
  }

  // 打开编辑表单
  function openEditForm(expert: Expert) {
    setEditingExpert(expert);
    setForm({
      name: expert.name,
      organization: expert.organization || '',
      title: expert.title || '',
      field: expert.field || '',
      contact_phone: expert.contact_phone || '',
      contact_email: expert.contact_email || '',
      project_experience: expert.project_experience || '',
      description: expert.description || '',
      security_level: expert.security_level,
    });
    setSelectedRatings(expert.ratings || {});
    setTags(expert.tags || []);
    setTagInput('');
    setShowForm(true);
  }

  // 保存
  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    const payload = {
      ...form,
      ratings: selectedRatings,
      tags,
    };

    if (editingExpert) {
      const res = await request<Expert>(`/experts/${editingExpert.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.success) { setShowForm(false); loadExperts(); }
    } else {
      const res = await request<Expert>('/experts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.success) { setShowForm(false); loadExperts(); }
    }
    setSaving(false);
  }

  // 删除
  async function handleDelete(id: string) {
    if (!confirm('确定删除该专家？')) return;
    const res = await request(`/experts/${id}`, { method: 'DELETE' });
    if (res.success) { setSelectedExpert(null); loadExperts(); }
  }

  // 添加标签
  function addTag() {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) { setTags([...tags, t]); setTagInput(''); }
  }

  // 切换能力项评分
  function toggleRating(qId: string) {
    setSelectedRatings(prev => {
      const current = prev[qId];
      if (current === undefined || current === null) return { ...prev, [qId]: 3 };
      if (current >= 5) { const next = { ...prev }; delete next[qId]; return next; }
      return { ...prev, [qId]: current + 1 };
    });
  }

  // 按大类分组能力项
  const groupedCategories = categories;

  return (
    <div>
      {/* 顶部操作栏 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="text" placeholder="搜索姓名/单位/领域..." value={keyword}
            onChange={e => setKeyword(e.target.value)}
            style={{
              width: 220, padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
              background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none',
            }}
          />
          <span style={{ fontSize: 11, color: '#64748b' }}>共 {experts.length} 位专家</span>
        </div>
        <button onClick={openAddForm} style={{
          padding: '6px 14px', borderRadius: 6, border: 'none', cursor: 'pointer',
          background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 12, fontWeight: 600,
        }}>+ 新增专家</button>
      </div>

      {/* 主内容：左侧列表 + 右侧详情 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, minHeight: 400 }}>
        {/* 左侧：专家列表 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 12, border: '1px solid rgba(148,163,184,0.12)', overflow: 'auto', maxHeight: 560 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>加载中...</div>
          ) : experts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
              <div style={{ fontSize: 36, marginBottom: 8 }}>🎓</div>
              <div>暂无专家数据</div>
              <div style={{ fontSize: 11, marginTop: 4 }}>点击右上角&ldquo;新增专家&rdquo;添加</div>
            </div>
          ) : (
            experts.map(expert => {
              const isActive = selectedExpert?.id === expert.id;
              const ratingCount = Object.keys(expert.ratings || {}).length;
              return (
                <div key={expert.id} onClick={() => setSelectedExpert(expert)} style={{
                  padding: '10px 12px', borderRadius: 8, marginBottom: 4, cursor: 'pointer',
                  background: isActive ? 'rgba(102,126,234,0.12)' : 'transparent',
                  border: isActive ? '1px solid rgba(102,126,234,0.25)' : '1px solid transparent',
                  transition: 'all 0.15s',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: '50%',
                      background: 'linear-gradient(135deg,#22d3ee,#06b6d4)',
                      color: '#fff', fontSize: 12, fontWeight: 700,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>{expert.name.charAt(0)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>{expert.name}</div>
                      <div style={{ fontSize: 10, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {expert.organization || '—'}{expert.title ? ` · ${expert.title}` : ''}
                      </div>
                    </div>
                    <div style={{ fontSize: 10, color: '#94a3b8', flexShrink: 0 }}>{ratingCount}项擅长</div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 右侧：详情/表单 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 16, border: '1px solid rgba(148,163,184,0.12)', overflow: 'auto', maxHeight: 560 }}>
          {showForm ? (
            /* === 新增/编辑表单 === */
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9', marginBottom: 12 }}>
                {editingExpert ? '编辑专家' : '新增专家'}
              </div>
              {/* 基本信息 */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                {[
                  { key: 'name', label: '姓名 *', required: true },
                  { key: 'organization', label: '单位' },
                  { key: 'title', label: '职称/头衔' },
                  { key: 'field', label: '擅长领域' },
                  { key: 'contact_phone', label: '联系电话' },
                  { key: 'contact_email', label: '联系邮箱' },
                ].map(f => (
                  <div key={f.key}>
                    <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>{f.label}</label>
                    <input value={(form as Record<string, string>)[f.key]} onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                      style={{
                        width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                        background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* 项目经验 */}
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>项目经验</label>
                <textarea value={form.project_experience} onChange={e => setForm(prev => ({ ...prev, project_experience: e.target.value }))}
                  rows={2} style={{
                    width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                    background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical',
                  }}
                />
              </div>

              {/* 标签 */}
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>标签</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
                  {tags.map(t => (
                    <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(34,211,238,0.1)', color: '#22d3ee', cursor: 'pointer' }}
                      onClick={() => setTags(tags.filter(x => x !== t))}>{t} ×</span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addTag())}
                    placeholder="输入标签后回车" style={{
                      flex: 1, padding: '4px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 11, outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* 能力勾选 */}
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 4, display: 'block' }}>擅长能力（点击切换评分，点击到6取消）</label>
                <div style={{ maxHeight: 180, overflow: 'auto' }}>
                  {categories.map(cat => (
                    <div key={cat.majorCategory} style={{ marginBottom: 6 }}>
                      <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', marginBottom: 2 }}>{cat.majorCategory} · {cat.name}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                        {cat.items.map(item => {
                          const rating = selectedRatings[item.id];
                          const selected = rating !== undefined && rating !== null;
                          return (
                            <span key={item.id} onClick={() => toggleRating(item.id)} style={{
                              fontSize: 10, padding: '2px 6px', borderRadius: 3, cursor: 'pointer',
                              background: selected ? getScoreColor(rating, 0.2) : 'rgba(148,163,184,0.06)',
                              color: selected ? getScoreColor(rating) : '#64748b',
                              border: selected ? `1px solid ${getScoreColor(rating, 0.3)}` : '1px solid transparent',
                            }}>
                              {item.title}{selected ? ` ${rating}` : ''}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 密级 */}
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>密级</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(['public', 'internal', 'confidential'] as const).map(level => (
                    <button key={level} onClick={() => setForm(prev => ({ ...prev, security_level: level }))} style={{
                      padding: '3px 10px', borderRadius: 4, border: 'none', cursor: 'pointer', fontSize: 11,
                      background: form.security_level === level ? 'rgba(102,126,234,0.2)' : 'rgba(148,163,184,0.06)',
                      color: form.security_level === level ? '#a5b4fc' : '#64748b',
                    }}>
                      {{ public: '🌐 公开', internal: '🔒 内部', confidential: '🔐 保密' }[level]}
                    </button>
                  ))}
                </div>
              </div>

              {/* 操作按钮 */}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button onClick={() => setShowForm(false)} style={{
                  padding: '6px 14px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
                  background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 12,
                }}>取消</button>
                <button onClick={handleSave} disabled={saving || !form.name.trim()} style={{
                  padding: '6px 14px', borderRadius: 6, border: 'none', cursor: saving ? 'wait' : 'pointer',
                  background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 12, fontWeight: 600,
                  opacity: saving || !form.name.trim() ? 0.5 : 1,
                }}>{saving ? '保存中...' : '保存'}</button>
              </div>
            </div>
          ) : selectedExpert ? (
            /* === 专家详情 === */
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: '50%',
                    background: 'linear-gradient(135deg,#22d3ee,#06b6d4)',
                    color: '#fff', fontSize: 16, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>{selectedExpert.name.charAt(0)}</div>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600, color: '#f1f5f9' }}>{selectedExpert.name}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      {selectedExpert.organization || '—'}{selectedExpert.title ? ` · ${selectedExpert.title}` : ''}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button onClick={() => openEditForm(selectedExpert)} style={{
                    padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                    background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 11,
                  }}>编辑</button>
                  <button onClick={() => handleDelete(selectedExpert.id)} style={{
                    padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(239,68,68,0.2)',
                    background: 'transparent', color: '#f87171', cursor: 'pointer', fontSize: 11,
                  }}>删除</button>
                </div>
              </div>

              {/* 基本信息 */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
                {[
                  { label: '擅长领域', value: selectedExpert.field },
                  { label: '联系电话', value: selectedExpert.contact_phone },
                  { label: '联系邮箱', value: selectedExpert.contact_email },
                  { label: '密级', value: { public: '🌐 公开', internal: '🔒 内部', confidential: '🔐 保密' }[selectedExpert.security_level] || selectedExpert.security_level },
                ].map(item => (
                  <div key={item.label} style={{ padding: '4px 0' }}>
                    <span style={{ fontSize: 10, color: '#64748b' }}>{item.label}: </span>
                    <span style={{ fontSize: 11, color: '#cbd5e1' }}>{item.value || '—'}</span>
                  </div>
                ))}
              </div>

              {/* 标签 */}
              {selectedExpert.tags && selectedExpert.tags.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>标签</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {selectedExpert.tags.map(t => (
                      <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(34,211,238,0.1)', color: '#22d3ee' }}>{t}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* 项目经验 */}
              {selectedExpert.project_experience && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>项目经验</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedExpert.project_experience}</div>
                </div>
              )}

              {/* 擅长能力 */}
              {Object.keys(selectedExpert.ratings || {}).length > 0 && (
                <div>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4 }}>擅长能力</div>
                  <div style={{ maxHeight: 260, overflow: 'auto' }}>
                    {categories.map(cat => {
                      const rated = cat.items.filter(i => selectedExpert.ratings[i.id] !== undefined);
                      if (rated.length === 0) return null;
                      return (
                        <div key={cat.majorCategory} style={{ marginBottom: 8 }}>
                          <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', marginBottom: 3, borderBottom: '1px solid rgba(148,163,184,0.1)', paddingBottom: 2 }}>{cat.majorCategory} · {cat.name}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {rated.map(item => {
                              const score = selectedExpert.ratings[item.id];
                              return (
                                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 4px', borderRadius: 3, background: getScoreColor(score, 0.06) }}>
                                  <span style={{ width: 6, height: 6, borderRadius: 2, background: getScoreColor(score), flexShrink: 0 }} />
                                  <span style={{ fontSize: 11, color: '#e2e8f0', flex: 1 }}>{item.title}</span>
                                  <span style={{ fontSize: 11, fontWeight: 700, color: getScoreColor(score) }}>{score}</span>
                                  <span style={{ fontSize: 9, color: getScoreColor(score, 0.8) }}>{SCORE_LABELS[Math.round(score)] || ''}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 备注 */}
              {selectedExpert.description && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>备注</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedExpert.description}</div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: 13 }}>
              请在左侧选择专家查看详情
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
