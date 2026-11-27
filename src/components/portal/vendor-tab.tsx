'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { request } from '@/lib/api';

// === 类型 ===
interface Vendor {
  id: string;
  company_name: string;
  qualification: string | null;
  field: string | null;
  contact_person: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  ratings: Record<string, number>;
  tags: string[];
  cases: string | null;
  description: string | null;
  /** 核心产品（公开产品线表述） */
  core_products: string | null;
  /** 核心优势（市场地位与交付能力概述） */
  core_advantages: string | null;
  /** 评分依据（市场地位定档 5/4/3 的公开资料依据） */
  rating_basis: string | null;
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
  company_name: '', qualification: '', field: '',
  contact_person: '', contact_phone: '', contact_email: '',
  cases: '', description: '',
  core_products: '', core_advantages: '', rating_basis: '',
  security_level: 'internal' as string,
};

export function VendorTab({ categories }: { categories: Category[] }) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedRatings, setSelectedRatings] = useState<Record<string, number | null>>({});
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [saving, setSaving] = useState(false);
  /** 视图模式：list=供应商能力清单（表格） profile=供应商档案（左右分栏） */
  const [viewMode, setViewMode] = useState<'list' | 'profile'>('list');
  /** 表单是否存在未保存的修改（切换供应商/取消时用于确认） */
  const [formDirty, setFormDirty] = useState(false);
  /** 列表请求序号：仅接受最后一次请求的结果，防止并发响应乱序覆盖新数据 */
  const loadSeqRef = useRef(0);
  /** 最新搜索关键字：供 loadVendors 实时读取，避免闭包拿到过期值 */
  const keywordRef = useRef('');
  /** 跳过首次防抖触发（首屏由 mount 加载） */
  const skipFirstDebounceRef = useRef(true);

  // 能力项 ID → 名称（用于清单视图「技术图谱补位」列）
  const questionTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      for (const item of cat.items) map.set(item.id, item.title);
    }
    return map;
  }, [categories]);

  const loadVendors = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    const kw = keywordRef.current.trim();
    const params = kw ? `?keyword=${encodeURIComponent(kw)}` : '';
    const res = await request<Vendor[]>(`/vendors${params}`);
    // 并发保护：若期间已有更新的请求发出，丢弃本次结果，避免旧数据覆盖刚保存的新数据
    if (seq !== loadSeqRef.current) return;
    if (res.success && res.data) setVendors(res.data);
    setLoading(false);
  }, []);

  // 首屏加载
  useEffect(() => { loadVendors(); }, [loadVendors]);

  // 搜索防抖：避免每次按键都发起请求，也避免响应乱序
  useEffect(() => {
    keywordRef.current = keyword;
    if (skipFirstDebounceRef.current) { skipFirstDebounceRef.current = false; return; }
    const timer = setTimeout(() => { loadVendors(); }, 300);
    return () => clearTimeout(timer);
  }, [keyword, loadVendors]);

  // 当 vendors 列表更新时，同步 selectedVendor 到最新数据
  useEffect(() => {
    if (selectedVendor) {
      const latest = vendors.find(v => v.id === selectedVendor.id);
      if (latest && latest !== selectedVendor) {
        setSelectedVendor(latest);
      }
    }
  }, [vendors]); // eslint-disable-line react-hooks/exhaustive-deps

  function openAddForm() {
    setEditingVendor(null);
    setForm(EMPTY_FORM);
    setSelectedRatings({});
    setTags([]);
    setTagInput('');
    setFormDirty(false);
    setShowForm(true);
  }

  function openEditForm(vendor: Vendor) {
    setEditingVendor(vendor);
    setForm({
      company_name: vendor.company_name,
      qualification: vendor.qualification || '',
      field: vendor.field || '',
      contact_person: vendor.contact_person || '',
      contact_phone: vendor.contact_phone || '',
      contact_email: vendor.contact_email || '',
      cases: vendor.cases || '',
      description: vendor.description || '',
      core_products: vendor.core_products || '',
      core_advantages: vendor.core_advantages || '',
      rating_basis: vendor.rating_basis || '',
      security_level: vendor.security_level,
    });
    setSelectedRatings(JSON.parse(JSON.stringify(vendor.ratings || {})));
    setTags([...(vendor.tags || [])]);
    setTagInput('');
    setFormDirty(false);
    setShowForm(true);
  }

  /** 关闭表单并清空全部编辑态，避免上一次编辑的数据残留到下一次 */
  function closeForm() {
    setShowForm(false);
    setEditingVendor(null);
    setForm(EMPTY_FORM);
    setSelectedRatings({});
    setTags([]);
    setTagInput('');
    setFormDirty(false);
  }

  /** 用户主动取消/关闭表单：有未保存修改时先确认 */
  function cancelForm() {
    if (formDirty && !confirm('修改尚未保存，确定放弃吗？')) return;
    closeForm();
  }

  /**
   * 切换选中的供应商。
   * 若当前正开着表单，必须先关闭并确认，否则会出现
   * "左侧高亮的是 B、右侧表单却是 A 的数据" 的错乱，
   * 保存时也会把 A 的内容写回 A，用户以为改的是 B（表现为"编辑没保存"）。
   * @returns 是否真正完成切换（被用户取消时返回 false）
   */
  function selectVendor(vendor: Vendor): boolean {
    if (showForm) {
      if (formDirty && !confirm('当前供应商的修改尚未保存，确定放弃并切换吗？')) return false;
      closeForm();
    }
    setSelectedVendor(vendor);
    return true;
  }

  async function handleSave() {
    if (!form.company_name.trim()) {
      alert('请填写供应商名称');
      return;
    }
    setSaving(true);
    const payload = { ...form, ratings: selectedRatings, tags };

    try {
      if (editingVendor) {
        const res = await request<Vendor>(`/vendors/${editingVendor.id}`, {
          method: 'PUT', body: JSON.stringify(payload),
        });
        if (res.success) {
          closeForm();
          await loadVendors();
          // selectedVendor 会通过 useEffect 自动同步到最新数据
        }
        else { alert(`保存失败: ${res.error || '未知错误'}`); }
      } else {
        const res = await request<Vendor>('/vendors', {
          method: 'POST', body: JSON.stringify(payload),
        });
        if (res.success) { closeForm(); await loadVendors(); }
        else { alert(`保存失败: ${res.error || '未知错误'}`); }
      }
    } catch (err) {
      alert(`保存异常: ${err instanceof Error ? err.message : '网络错误'}`);
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm('确定删除该供应商？')) return;
    const res = await request(`/vendors/${id}`, { method: 'DELETE' });
    if (res.success) { setSelectedVendor(null); await loadVendors(); }
  }

  function addTag() {
    const t = tagInput.trim();
    if (t && !tags.includes(t)) { setTags([...tags, t]); setTagInput(''); setFormDirty(true); }
  }

  function toggleRating(qId: string) {
    setSelectedRatings(prev => {
      const current = prev[qId];
      if (current === undefined || current === null) return { ...prev, [qId]: 3 };
      if (current >= 5) { const next = { ...prev }; delete next[qId]; return next; }
      return { ...prev, [qId]: current + 1 };
    });
    setFormDirty(true);
  }

  return (
    <div>
      {/* 顶部操作栏 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* 视图切换 */}
          <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', border: '1px solid rgba(148,163,184,0.2)' }}>
            {([
              { key: 'list' as const, label: '能力清单' },
              { key: 'profile' as const, label: '供应商档案' },
            ]).map(v => (
              <button key={v.key} onClick={() => setViewMode(v.key)} style={{
                padding: '6px 12px', border: 'none', cursor: 'pointer', fontSize: 12,
                background: viewMode === v.key ? 'rgba(102,126,234,0.22)' : 'transparent',
                color: viewMode === v.key ? '#a5b4fc' : '#64748b',
              }}>{v.label}</button>
            ))}
          </div>
          <input
            type="text" placeholder="搜索公司名/产品/优势..." value={keyword}
            onChange={e => setKeyword(e.target.value)}
            style={{
              width: 220, padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
              background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none',
            }}
          />
          <span style={{ fontSize: 11, color: '#64748b' }}>共 {vendors.length} 家供应商</span>
        </div>
        <button onClick={openAddForm} style={{
          padding: '6px 14px', borderRadius: 6, border: 'none', cursor: 'pointer',
          background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 12, fontWeight: 600,
        }}>+ 新增供应商</button>
      </div>

      {viewMode === 'list' ? (
        /* === 供应商能力清单（表格视图，与 2026 供应商能力梳理表同构） === */
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, border: '1px solid rgba(148,163,184,0.12)', overflow: 'auto', maxHeight: 600 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>加载中...</div>
          ) : vendors.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
              <div style={{ fontSize: 36, marginBottom: 8 }}>🏢</div>
              <div>暂无供应商数据</div>
              <div style={{ fontSize: 11, marginTop: 4 }}>点击右上角&ldquo;新增供应商&rdquo;添加</div>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr>
                  {['供应商', '核心产品', '核心优势', '技术图谱补位'].map(h => (
                    <th key={h} style={{
                      position: 'sticky', top: 0, zIndex: 1, textAlign: 'left', padding: '9px 12px',
                      background: 'rgba(30,41,59,0.98)', color: '#94a3b8', fontWeight: 600, fontSize: 11,
                      borderBottom: '1px solid rgba(148,163,184,0.2)', whiteSpace: 'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vendors.map(v => {
                  const ratingEntries = Object.entries(v.ratings || {});
                  return (
                    <tr key={v.id} onClick={() => { if (selectVendor(v)) setViewMode('profile'); }} style={{
                      cursor: 'pointer', borderBottom: '1px solid rgba(148,163,184,0.08)',
                      background: selectedVendor?.id === v.id ? 'rgba(102,126,234,0.08)' : 'transparent',
                    }}>
                      <td style={{ padding: '9px 12px', verticalAlign: 'top', minWidth: 240 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ color: '#e2e8f0', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.company_name}</div>
                          <button onClick={e => { e.stopPropagation(); openEditForm(v); }} style={{
                            padding: '1px 6px', borderRadius: 3, border: '1px solid rgba(148,163,184,0.2)',
                            background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 10, flexShrink: 0,
                          }}>编辑</button>
                        </div>
                        {v.field && <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{v.field}</div>}
                      </td>
                      <td style={{ padding: '9px 12px', verticalAlign: 'top', minWidth: 200, color: '#cbd5e1', lineHeight: 1.6 }}>
                        {v.core_products || '—'}
                      </td>
                      <td style={{ padding: '9px 12px', verticalAlign: 'top', minWidth: 200, color: '#cbd5e1', lineHeight: 1.6 }}>
                        {v.core_advantages || '—'}
                      </td>
                      <td style={{ padding: '9px 12px', verticalAlign: 'top', minWidth: 220 }}>
                        {ratingEntries.length === 0 ? (
                          <span style={{ color: '#64748b' }}>—</span>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {ratingEntries.map(([qid, score]) => (
                              <span key={qid} style={{
                                fontSize: 10, padding: '1px 6px', borderRadius: 3, whiteSpace: 'nowrap',
                                background: getScoreColor(score, 0.15), color: getScoreColor(score),
                              }}>
                                {questionTitleMap.get(qid) || '已下线能力项'} {score}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, minHeight: 400 }}>
        {/* 左侧：供应商列表 */}
        <div style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: 12, border: '1px solid rgba(148,163,184,0.12)', overflow: 'auto', maxHeight: 560 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>加载中...</div>
          ) : vendors.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>
              <div style={{ fontSize: 36, marginBottom: 8 }}>🏢</div>
              <div>暂无供应商数据</div>
              <div style={{ fontSize: 11, marginTop: 4 }}>点击右上角&ldquo;新增供应商&rdquo;添加</div>
            </div>
          ) : (
            vendors.map(vendor => {
              const isActive = selectedVendor?.id === vendor.id;
              const ratingCount = Object.keys(vendor.ratings || {}).length;
              return (
                <div key={vendor.id} onClick={() => selectVendor(vendor)} style={{
                  padding: '10px 12px', borderRadius: 8, marginBottom: 4, cursor: 'pointer',
                  background: isActive ? 'rgba(102,126,234,0.12)' : 'transparent',
                  border: isActive ? '1px solid rgba(102,126,234,0.25)' : '1px solid transparent',
                  transition: 'all 0.15s',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{
                      width: 32, height: 32, borderRadius: 6,
                      background: 'linear-gradient(135deg,#f59e0b,#d97706)',
                      color: '#fff', fontSize: 12, fontWeight: 700,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>{vendor.company_name.charAt(0)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>{vendor.company_name}</div>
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
                {editingVendor ? `编辑供应商 · ${editingVendor.company_name}` : '新增供应商'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                {[
                  { key: 'company_name', label: '公司名称 *', required: true },
                  { key: 'qualification', label: '资质等级' },
                  { key: 'field', label: '擅长领域' },
                  { key: 'contact_person', label: '联系人' },
                  { key: 'contact_phone', label: '联系电话' },
                  { key: 'contact_email', label: '联系邮箱' },
                ].map(f => (
                  <div key={f.key}>
                    <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>{f.label}</label>
                    <input value={(form as Record<string, string>)[f.key]} onChange={e => { setForm(prev => ({ ...prev, [f.key]: e.target.value })); setFormDirty(true); }}
                      style={{
                        width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                        background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* 供应商能力梳理信息（2026 梳理表口径） */}
              <div style={{ marginBottom: 12, padding: 10, borderRadius: 8, border: '1px solid rgba(148,163,184,0.12)', background: 'rgba(15,23,42,0.35)' }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>供应商能力梳理信息</div>
                {[
                  { key: 'core_products', label: '核心产品', rows: 2, placeholder: '如：苍穹平台、星瀚/星空ERP、苍穹AI平台' },
                  { key: 'core_advantages', label: '核心优势', rows: 2, placeholder: '如：企业经营与财务资深，AI+ERP' },
                  { key: 'rating_basis', label: '评分依据', rows: 2, placeholder: '市场地位定档依据（5/4/3 分档的公开资料来源与结论）' },
                ].map(f => (
                  <div key={f.key} style={{ marginBottom: 8 }}>
                    <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>{f.label}</label>
                    <textarea
                      value={(form as Record<string, string>)[f.key]}
                      placeholder={f.placeholder}
                      onChange={e => { setForm(prev => ({ ...prev, [f.key]: e.target.value })); setFormDirty(true); }}
                      rows={f.rows}
                      style={{
                        width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                        background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* 代表案例 */}
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>代表案例</label>
                <textarea value={form.cases} onChange={e => { setForm(prev => ({ ...prev, cases: e.target.value })); setFormDirty(true); }}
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
                    <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(251,191,36,0.1)', color: '#fbbf24', cursor: 'pointer' }}
                      onClick={() => { setTags(tags.filter(x => x !== t)); setFormDirty(true); }}>{t} ×</span>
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
                    <button key={level} onClick={() => { setForm(prev => ({ ...prev, security_level: level })); setFormDirty(true); }} style={{
                      padding: '3px 10px', borderRadius: 4, border: 'none', cursor: 'pointer', fontSize: 11,
                      background: form.security_level === level ? 'rgba(102,126,234,0.2)' : 'rgba(148,163,184,0.06)',
                      color: form.security_level === level ? '#a5b4fc' : '#64748b',
                    }}>
                      {{ public: '🌐 公开', internal: '🔒 内部', confidential: '🔐 保密' }[level]}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button onClick={cancelForm} style={{
                  padding: '6px 14px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
                  background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 12,
                }}>取消</button>
                <button onClick={handleSave} disabled={saving || !form.company_name.trim()} style={{
                  padding: '6px 14px', borderRadius: 6, border: 'none', cursor: saving ? 'wait' : 'pointer',
                  background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 12, fontWeight: 600,
                  opacity: saving || !form.company_name.trim() ? 0.5 : 1,
                }}>{saving ? '保存中...' : '保存'}</button>
              </div>
            </div>
          ) : selectedVendor ? (
            /* === 供应商详情 === */
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 8,
                    background: 'linear-gradient(135deg,#f59e0b,#d97706)',
                    color: '#fff', fontSize: 16, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>{selectedVendor.company_name.charAt(0)}</div>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600, color: '#f1f5f9' }}>{selectedVendor.company_name}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>{selectedVendor.field || '—'}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button onClick={() => openEditForm(selectedVendor)} style={{
                    padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                    background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 11,
                  }}>编辑</button>
                  <button onClick={() => handleDelete(selectedVendor.id)} style={{
                    padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(239,68,68,0.2)',
                    background: 'transparent', color: '#f87171', cursor: 'pointer', fontSize: 11,
                  }}>删除</button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 12 }}>
                {[
                  { label: '擅长领域', value: selectedVendor.field },
                  { label: '资质等级', value: selectedVendor.qualification },
                  { label: '联系人', value: selectedVendor.contact_person },
                  { label: '联系电话', value: selectedVendor.contact_phone },
                  { label: '联系邮箱', value: selectedVendor.contact_email },
                  { label: '密级', value: { public: '🌐 公开', internal: '🔒 内部', confidential: '🔐 保密' }[selectedVendor.security_level] || selectedVendor.security_level },
                ].map(item => (
                  <div key={item.label} style={{ padding: '4px 0' }}>
                    <span style={{ fontSize: 10, color: '#64748b' }}>{item.label}: </span>
                    <span style={{ fontSize: 11, color: '#cbd5e1' }}>{item.value || '—'}</span>
                  </div>
                ))}
              </div>

              {selectedVendor.tags && selectedVendor.tags.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>标签</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {selectedVendor.tags.map(t => (
                      <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(251,191,36,0.1)', color: '#fbbf24' }}>{t}</span>
                    ))}
                  </div>
                </div>
              )}

              {selectedVendor.core_products && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>核心产品</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedVendor.core_products}</div>
                </div>
              )}

              {selectedVendor.core_advantages && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>核心优势</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedVendor.core_advantages}</div>
                </div>
              )}

              {selectedVendor.rating_basis && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>评分依据</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedVendor.rating_basis}</div>
                </div>
              )}

              {selectedVendor.cases && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>代表案例</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedVendor.cases}</div>
                </div>
              )}

              {Object.keys(selectedVendor.ratings || {}).length > 0 && (
                <div>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4 }}>擅长能力</div>
                  <div style={{ maxHeight: 260, overflow: 'auto' }}>
                    {categories.filter(cat => cat.items.some(i => selectedVendor.ratings[i.id] !== undefined)).map(cat => {
                      const rated = cat.items.filter(i => selectedVendor.ratings[i.id] !== undefined);
                      return (
                        <div key={cat.majorCategory + '-' + cat.name} style={{ marginBottom: 8 }}>
                          <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', marginBottom: 3, borderBottom: '1px solid rgba(148,163,184,0.1)', paddingBottom: 2 }}>{cat.majorCategory} · {cat.name}</div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {rated.map(item => {
                              const score = selectedVendor.ratings[item.id];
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

              {selectedVendor.description && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10, color: '#64748b', marginBottom: 3 }}>备注</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selectedVendor.description}</div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: 13 }}>
              请在左侧选择供应商查看详情
            </div>
          )}
        </div>
      </div>
      )}

      {/* === 清单视图下的新增/编辑表单覆盖层 === */}
      {viewMode === 'list' && showForm && (
        <div onClick={cancelForm} style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            width: '680px', maxHeight: '85vh', overflow: 'auto', borderRadius: 12, padding: 20,
            background: 'rgba(30,41,59,0.98)', border: '1px solid rgba(148,163,184,0.2)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#f1f5f9' }}>
                {editingVendor ? `编辑供应商 · ${editingVendor.company_name}` : '新增供应商'}
              </div>
              <button onClick={cancelForm} style={{
                background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: 18,
              }}>×</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              {[
                { key: 'company_name', label: '公司名称 *', required: true },
                { key: 'qualification', label: '资质等级' },
                { key: 'field', label: '擅长领域' },
                { key: 'contact_person', label: '联系人' },
                { key: 'contact_phone', label: '联系电话' },
                { key: 'contact_email', label: '联系邮箱' },
              ].map(f => (
                <div key={f.key}>
                  <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>{f.label}</label>
                  <input value={(form as Record<string, string>)[f.key]} onChange={e => { setForm(prev => ({ ...prev, [f.key]: e.target.value })); setFormDirty(true); }}
                    style={{
                      width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none',
                    }}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 12, padding: 10, borderRadius: 8, border: '1px solid rgba(148,163,184,0.12)', background: 'rgba(15,23,42,0.35)' }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>供应商能力梳理信息</div>
              {[
                { key: 'core_products', label: '核心产品', rows: 2, placeholder: '如：苍穹平台、星瀚/星空ERP、苍穹AI平台' },
                { key: 'core_advantages', label: '核心优势', rows: 2, placeholder: '如：企业经营与财务资深，AI+ERP' },
                { key: 'rating_basis', label: '评分依据', rows: 2, placeholder: '市场地位定档依据（5/4/3 分档的公开资料来源与结论）' },
              ].map(f => (
                <div key={f.key} style={{ marginBottom: 8 }}>
                  <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>{f.label}</label>
                  <textarea
                    value={(form as Record<string, string>)[f.key]}
                    placeholder={f.placeholder}
                    onChange={e => { setForm(prev => ({ ...prev, [f.key]: e.target.value })); setFormDirty(true); }}
                    rows={f.rows}
                    style={{
                      width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical',
                    }}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>代表案例</label>
              <textarea value={form.cases} onChange={e => { setForm(prev => ({ ...prev, cases: e.target.value })); setFormDirty(true); }}
                rows={2} style={{
                  width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid rgba(148,163,184,0.2)',
                  background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical',
                }}
              />
            </div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>标签</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
                {tags.map(t => (
                  <span key={t} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, background: 'rgba(251,191,36,0.1)', color: '#fbbf24', cursor: 'pointer' }}
                    onClick={() => { setTags(tags.filter(x => x !== t)); setFormDirty(true); }}>{t} ×</span>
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
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 10, color: '#94a3b8', marginBottom: 2, display: 'block' }}>密级</label>
              <div style={{ display: 'flex', gap: 4 }}>
                {(['public', 'internal', 'confidential'] as const).map(level => (
                  <button key={level} onClick={() => { setForm(prev => ({ ...prev, security_level: level })); setFormDirty(true); }} style={{
                    padding: '3px 10px', borderRadius: 4, border: 'none', cursor: 'pointer', fontSize: 11,
                    background: form.security_level === level ? 'rgba(102,126,234,0.2)' : 'rgba(148,163,184,0.06)',
                    color: form.security_level === level ? '#a5b4fc' : '#64748b',
                  }}>
                    {{ public: '🌐 公开', internal: '🔒 内部', confidential: '🔐 保密' }[level]}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={cancelForm} style={{
                padding: '6px 14px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)',
                background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 12,
              }}>取消</button>
              <button onClick={handleSave} disabled={saving || !form.company_name.trim()} style={{
                padding: '6px 14px', borderRadius: 6, border: 'none', cursor: saving ? 'wait' : 'pointer',
                background: 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 12, fontWeight: 600,
                opacity: saving || !form.company_name.trim() ? 0.5 : 1,
              }}>{saving ? '保存中...' : '保存'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
