'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { request } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import { renderMarkdownToHtml } from '@/lib/markdown';
import { RATING_DESCRIPTIONS } from '@/lib/types';

// ===== 类型定义 =====
interface Category {
  name: string;
  order: number;
  majorCategory: string;
  items: CategoryItem[];
}
interface CategoryItem {
  id: string;
  title: string;
  concept?: string;
  hasRating?: boolean;
  questionOrder: number;
}
interface CapabilityDescription {
  id: string;
  question_id: string;
  description: string;
  level_definitions: Record<string, string>;
  typical_cases: string;
  key_technologies: string;
  security_level: string;
  created_by?: string;
  interview_questions?: { id: string; title: string; category: string; question_order: number };
}
interface KnowledgeDoc {
  id: string;
  title: string;
  doc_type: 'wiki' | 'extracted' | 'link' | 'file';
  knowledge_category: 'methodology' | 'case' | 'standard' | 'reference';
  content: string;
  external_url?: string;
  platform?: string;
  file_storage_path?: string;
  file_original_name?: string;
  file_size?: number;
  file_mime_type?: string;
  file_download_url?: string;
  extraction_version: number;
  linked_capabilities: string[];
  tags: string[];
  security_level: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}
interface KnowledgeStats {
  totalDocs: number;
  totalCapabilities: number;
  coveredCapabilities: number;
  describedCapabilities: number;
  categoryCounts: Record<string, number>;
  capabilityDocCounts: Record<string, number>;
  categoryRecentDocs: Record<string, Array<{ id: string; title: string; doc_type: string; knowledge_category: string; updated_at: string }>>;
}

type ViewMode = 'browse' | 'capability' | 'doc-view' | 'doc-edit' | 'doc-create' | 'link-create' | 'file-upload' | 'description-edit';

// 知识分类常量
const KNOWLEDGE_CATEGORIES: Record<string, { label: string; icon: string; color: string }> = {
  methodology: { label: '工作方法', icon: '🛠', color: '#22d3ee' },
  case: { label: '相关案例', icon: '📋', color: '#f59e0b' },
  standard: { label: '产品工具', icon: '🔧', color: '#a78bfa' },
  reference: { label: '其它资料', icon: '📁', color: '#94a3b8' },
};

export default function KnowledgePage() {
  const { role } = useAuth();
  const isAdmin = role !== 'viewer';
  const [categories, setCategories] = useState<Category[]>([]);
  const [descriptions, setDescriptions] = useState<Record<string, CapabilityDescription>>({});
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [stats, setStats] = useState<KnowledgeStats | null>(null);
  const [loading, setLoading] = useState(true);

  // 视图状态
  const [viewMode, setViewMode] = useState<ViewMode>('browse');
  const [selectedCapabilityId, setSelectedCapabilityId] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDoc | null>(null);
  const [searchKeyword, setSearchKeyword] = useState('');

  // 表单状态
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editLinkedCapabilities, setEditLinkedCapabilities] = useState<string[]>([]);
  const [editSecurityLevel, setEditSecurityLevel] = useState('internal');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [editKnowledgeCategory, setEditKnowledgeCategory] = useState<string>('reference');
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [editExternalUrl, setEditExternalUrl] = useState('');
  const [editPlatform, setEditPlatform] = useState('other');
  const [editDescription, setEditDescription] = useState('');
  const [editLevelDefs, setEditLevelDefs] = useState<Record<string, string>>({});
  const [editTypicalCases, setEditTypicalCases] = useState('');
  const [editKeyTech, setEditKeyTech] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // 初始化加载
  useEffect(() => {
    async function init() {
      setLoading(true);
      const [dashRes, descRes, statsRes] = await Promise.all([
        request<{ categories: Category[]; questionScores: Record<string, unknown> }>('/dashboard'),
        request<CapabilityDescription[]>('/capability-descriptions'),
        request<KnowledgeStats>('/knowledge-stats'),
      ]);
      if (dashRes.success && dashRes.data) setCategories(dashRes.data.categories);
      if (descRes.success && descRes.data) {
        const map: Record<string, CapabilityDescription> = {};
        for (const d of descRes.data) map[d.question_id] = d;
        setDescriptions(map);
      }
      if (statsRes.success && statsRes.data) setStats(statsRes.data);
      setLoading(false);
    }
    init();
  }, []);

  // 加载某能力项关联的文档
  const loadDocsForCapability = useCallback(async (capId: string) => {
    const res = await request<KnowledgeDoc[]>(`/knowledge-docs?capability_id=${capId}`);
    if (res.success && res.data) setDocs(res.data);
  }, []);

  // 搜索文档
  const searchDocs = useCallback(async (keyword: string) => {
    if (!keyword.trim()) { setDocs([]); return; }
    const res = await request<KnowledgeDoc[]>(`/knowledge-docs?keyword=${encodeURIComponent(keyword)}`);
    if (res.success && res.data) setDocs(res.data);
  }, []);

  // 大类分组
  const groupedCategories = useMemo(() => {
    const groups: Record<string, Category[]> = {};
    for (const cat of categories) {
      const key = cat.majorCategory;
      if (!groups[key]) groups[key] = [];
      groups[key].push(cat);
    }
    return groups;
  }, [categories]);

  // 选中的能力项信息
  const selectedCapItem = useMemo(() => {
    if (!selectedCapabilityId) return null;
    for (const cat of categories) {
      const found = cat.items.find(i => i.id === selectedCapabilityId);
      if (found) return { ...found, categoryName: cat.name, majorCategory: cat.majorCategory };
    }
    return null;
  }, [selectedCapabilityId, categories]);

  const selectedCapDesc = selectedCapabilityId ? descriptions[selectedCapabilityId] : null;

  // 导航到能力项详情
  const openCapability = (capId: string) => {
    setSelectedCapabilityId(capId);
    setViewMode('capability');
    setFilterCategory(null);
    loadDocsForCapability(capId);
  };

  // 保存Wiki文档
  const saveWiki = async () => {
    setSaving(true);
    try {
      const body = {
        title: editTitle,
        doc_type: 'wiki',
        content: editContent,
        linked_capabilities: editLinkedCapabilities,
        tags: editTags,
        security_level: editSecurityLevel,
        knowledge_category: editKnowledgeCategory,
      };
      if (selectedDoc) {
        const res = await request<KnowledgeDoc>(`/knowledge-docs/${selectedDoc.id}`, {
          method: 'PUT', body: JSON.stringify(body),
        });
        if (res.success) { setSelectedDoc(res.data || null); }
      } else {
        const res = await request<KnowledgeDoc>('/knowledge-docs', {
          method: 'POST', body: JSON.stringify(body),
        });
        if (res.success) { setSelectedDoc(res.data || null); }
      }
      if (selectedCapabilityId) loadDocsForCapability(selectedCapabilityId);
      setViewMode('doc-view');
    } finally { setSaving(false); }
  };

  // 保存外部链接
  const saveLink = async () => {
    if (!editExternalUrl.trim()) return;
    setSaving(true);
    try {
      const body = {
        title: editTitle,
        doc_type: 'link',
        external_url: editExternalUrl,
        platform: editPlatform,
        linked_capabilities: editLinkedCapabilities,
        tags: editTags,
        security_level: editSecurityLevel,
        knowledge_category: editKnowledgeCategory,
      };
      const res = await request<KnowledgeDoc>('/knowledge-docs', {
        method: 'POST', body: JSON.stringify(body),
      });
      if (res.success && selectedCapabilityId) loadDocsForCapability(selectedCapabilityId);
      setViewMode('capability');
    } finally { setSaving(false); }
  };

  // 上传文件
  const handleFileUpload = async () => {
    if (!uploadFile) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('title', editTitle || uploadFile.name.replace(/\.[^.]+$/, ''));
      fd.append('linked_capabilities', JSON.stringify(editLinkedCapabilities));
      fd.append('security_level', editSecurityLevel);
      fd.append('knowledge_category', editKnowledgeCategory);
      const res = await request<KnowledgeDoc>('/knowledge-upload', { method: 'POST', body: fd });
      if (res.success && selectedCapabilityId) loadDocsForCapability(selectedCapabilityId);
      setViewMode('capability');
    } finally { setUploading(false); }
  };

  // 保存能力说明
  const saveDescription = async () => {
    if (!selectedCapabilityId) return;
    setSaving(true);
    try {
      const res = await request<CapabilityDescription>('/capability-descriptions', {
        method: 'POST',
        body: JSON.stringify({
          question_id: selectedCapabilityId,
          description: editDescription,
          level_definitions: editLevelDefs,
          typical_cases: editTypicalCases,
          key_technologies: editKeyTech,
          security_level: editSecurityLevel,
        }),
      });
      if (res.success && res.data) {
        setDescriptions(prev => ({ ...prev, [selectedCapabilityId]: res.data! }));
      }
      setViewMode('capability');
    } finally { setSaving(false); }
  };

  // 删除文档
  const deleteDoc = async (docId: string) => {
    const res = await request(`/knowledge-docs/${docId}`, { method: 'DELETE' });
    if (res.success && selectedCapabilityId) loadDocsForCapability(selectedCapabilityId);
  };

  // 打开编辑文档
  const openEditDoc = (doc: KnowledgeDoc) => {
    setSelectedDoc(doc);
    setEditTitle(doc.title);
    setEditContent(doc.content);
    setEditLinkedCapabilities(doc.linked_capabilities || []);
    setEditSecurityLevel(doc.security_level);
    setEditTags(doc.tags || []);
    setEditKnowledgeCategory(doc.knowledge_category || 'reference');
    setViewMode('doc-edit');
  };

  // 打开新建Wiki
  const openCreateWiki = () => {
    setSelectedDoc(null);
    setEditTitle('');
    setEditContent('');
    setEditLinkedCapabilities(selectedCapabilityId ? [selectedCapabilityId] : []);
    setEditSecurityLevel('internal');
    setEditTags([]);
    setTagInput('');
    setEditKnowledgeCategory('reference');
    setViewMode('doc-create');
  };

  // 打开新建外部链接
  const openCreateLink = () => {
    setEditTitle('');
    setEditExternalUrl('');
    setEditPlatform('other');
    setEditLinkedCapabilities(selectedCapabilityId ? [selectedCapabilityId] : []);
    setEditSecurityLevel('internal');
    setEditTags([]);
    setEditKnowledgeCategory('reference');
    setViewMode('link-create');
  };

  // 打开文件上传
  const openFileUpload = () => {
    setEditTitle('');
    setUploadFile(null);
    setEditLinkedCapabilities(selectedCapabilityId ? [selectedCapabilityId] : []);
    setEditSecurityLevel('internal');
    setEditKnowledgeCategory('reference');
    setViewMode('file-upload');
  };

  // 打开编辑能力说明
  const openEditDescription = () => {
    if (!selectedCapDesc && !selectedCapabilityId) return;
    setEditDescription(selectedCapDesc?.description || '');
    setEditLevelDefs(selectedCapDesc?.level_definitions || {});
    setEditTypicalCases(selectedCapDesc?.typical_cases || '');
    setEditKeyTech(selectedCapDesc?.key_technologies || '');
    setEditSecurityLevel(selectedCapDesc?.security_level || 'internal');
    setViewMode('description-edit');
  };

  // 下载原文件
  const downloadFile = async (doc: KnowledgeDoc) => {
    const res = await request<KnowledgeDoc & { file_download_url: string }>(`/knowledge-docs/${doc.id}`);
    if (res.success && res.data?.file_download_url) {
      const response = await fetch(res.data.file_download_url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.file_original_name || 'download';
      link.click();
      window.URL.revokeObjectURL(url);
    }
  };

  // 文档类型图标
  const docTypeIcon = (type: string) => {
    switch (type) {
      case 'wiki': return '📝';
      case 'extracted': return '📄';
      case 'link': return '🔗';
      case 'file': return '📎';
      default: return '📄';
    }
  };

  // ===== 渲染 =====
  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#94a3b8' }}>加载中...</div>;

  return (
    <div style={{ padding: '20px 24px', maxWidth: 1200, margin: '0 auto' }}>
      {/* ===== 顶部搜索栏 ===== */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
        <h1 style={{ fontSize: 18, fontWeight: 700, color: '#e2e8f0', margin: 0 }}>知识库</h1>
        <div style={{ flex: 1 }} />
        <div style={{ position: 'relative', width: 280 }}>
          <input
            type="text"
            placeholder="搜索文档标题或内容..."
            value={searchKeyword}
            onChange={e => setSearchKeyword(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') searchDocs(searchKeyword); }}
            style={{ width: '100%', padding: '6px 12px 6px 30px', borderRadius: 8, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 12, outline: 'none' }}
          />
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontSize: 12 }}>🔍</span>
        </div>
      </div>

      {/* ===== 统计概览 ===== */}
      {stats && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
          {[
            { label: '文档总数', value: stats.totalDocs, color: '#22d3ee' },
            { label: '能力说明', value: `${stats.describedCapabilities}/${stats.totalCapabilities}`, color: '#a78bfa' },
            { label: '文档覆盖', value: `${stats.coveredCapabilities}/${stats.totalCapabilities}`, color: '#34d399' },
          ].map(s => (
            <div key={s.label} style={{ flex: 1, padding: '10px 14px', borderRadius: 8, background: '#1e293b', borderLeft: `3px solid ${s.color}` }}>
              <div style={{ fontSize: 10, color: '#64748b' }}>{s.label}</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: s.color, marginTop: 2 }}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 20 }}>
        {/* ===== 左侧：能力维度导航 ===== */}
        <div style={{ width: 260, flexShrink: 0 }}>
          <div style={{ background: '#1e293b', borderRadius: 10, padding: 14, maxHeight: 'calc(100vh - 240px)', overflowY: 'auto' }}>
            {Object.entries(groupedCategories).map(([major, cats]) => (
              <div key={major} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1 }}>
                  {major}
                </div>
                {cats.map(cat => (
                  <div key={cat.name}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: '#cbd5e1', marginBottom: 3, marginTop: 6, paddingLeft: 4 }}>
                      {cat.name}
                    </div>
                    {cat.items.map(item => {
                      const hasDesc = !!descriptions[item.id];
                      const capDocCount = stats?.capabilityDocCounts?.[item.id] || 0;
                      const isActive = selectedCapabilityId === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => { setSearchKeyword(''); openCapability(item.id); }}
                          style={{
                            padding: '4px 8px', borderRadius: 4, cursor: 'pointer', fontSize: 11,
                            color: isActive ? '#22d3ee' : '#94a3b8', background: isActive ? 'rgba(34,211,238,0.08)' : 'transparent',
                            display: 'flex', alignItems: 'center', gap: 4, transition: 'all 0.15s',
                          }}
                        >
                          <span style={{ fontSize: 8 }}>
                            {hasDesc ? '📖' : '○'}
                          </span>
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                          {capDocCount > 0 && (
                            <span style={{ fontSize: 9, color: '#22d3ee', fontWeight: 600, flexShrink: 0 }}>({capDocCount})</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ===== 右侧：内容区域 ===== */}
        <div style={{ flex: 1, minWidth: 0 }}>

          {/* ---- 浏览模式：搜索结果 ---- */}
          {viewMode === 'browse' && searchKeyword && docs.length > 0 && (
            <div>
              <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 12 }}>搜索结果：{docs.length} 篇文档</div>
              {docs.map(doc => (
                <DocCard key={doc.id} doc={doc} onClick={() => { setSelectedDoc(doc); setViewMode('doc-view'); }} onDelete={deleteDoc} isAdmin={isAdmin} />
              ))}
            </div>
          )}

          {/* ---- 浏览模式：分类筛选 ---- */}
          {viewMode === 'browse' && !searchKeyword && filterCategory && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: KNOWLEDGE_CATEGORIES[filterCategory]?.color || '#94a3b8', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {KNOWLEDGE_CATEGORIES[filterCategory]?.icon} {KNOWLEDGE_CATEGORIES[filterCategory]?.label}
                </span>
                <span style={{ fontSize: 10, color: '#667eea', cursor: 'pointer', fontWeight: 500 }}
                  onClick={() => setFilterCategory(null)}
                >← 返回</span>
              </div>
              {docs.filter(d => (d.knowledge_category || 'reference') === filterCategory).length > 0 ? (
                docs.filter(d => (d.knowledge_category || 'reference') === filterCategory).map(doc => (
                  <DocCard key={doc.id} doc={doc} onClick={() => { setSelectedDoc(doc); setViewMode('doc-view'); }} onDelete={deleteDoc} isAdmin={isAdmin} />
                ))
              ) : (
                <div style={{ fontSize: 12, color: '#475569', padding: '20px 0', textAlign: 'center' }}>暂无{KNOWLEDGE_CATEGORIES[filterCategory]?.label}</div>
              )}
            </div>
          )}

          {/* ---- 浏览模式：2x2 知识分类网格 ---- */}
          {viewMode === 'browse' && !searchKeyword && !filterCategory && stats && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, height: 'calc(100vh - 220px)', minHeight: 400 }}>
              {Object.entries(KNOWLEDGE_CATEGORIES).map(([catKey, catInfo]) => {
                const catDocs = stats.categoryRecentDocs?.[catKey] || [];
                const catCount = stats.categoryCounts?.[catKey] || 0;
                return (
                  <div key={catKey} style={{ background: '#1e293b', borderRadius: 10, padding: '12px 14px', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid #334155' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexShrink: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: catInfo.color, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {catInfo.icon} {catInfo.label}
                        {catCount > 0 && <span style={{ fontSize: 10, color: '#64748b', fontWeight: 400 }}>({catCount})</span>}
                      </span>
                      {catCount > 0 && (
                        <span style={{ fontSize: 10, color: '#667eea', cursor: 'pointer', fontWeight: 500 }}
                          onClick={() => { setFilterCategory(catKey); setSearchKeyword(''); }}
                        >更多 →</span>
                      )}
                    </div>
                    <div style={{ flex: 1, overflowY: 'auto' }}>
                      {catDocs.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {catDocs.map(rd => (
                            <div key={rd.id} style={{ padding: '7px 10px', borderRadius: 6, background: '#0f172a', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, border: '1px solid transparent', transition: 'border-color 0.15s' }}
                              onMouseEnter={e => (e.currentTarget.style.borderColor = '#334155')}
                              onMouseLeave={e => (e.currentTarget.style.borderColor = 'transparent')}
                              onClick={async () => {
                                const res = await request<KnowledgeDoc>(`/knowledge-docs/${rd.id}`);
                                if (res.success && res.data) { setSelectedDoc(res.data); setViewMode('doc-view'); }
                              }}
                            >
                              <span style={{ fontSize: 13 }}>{docTypeIcon(rd.doc_type)}</span>
                              <span style={{ fontSize: 11, color: '#e2e8f0', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rd.title}</span>
                              <span style={{ fontSize: 9, color: '#64748b', flexShrink: 0 }}>{new Date(rd.updated_at).toLocaleDateString()}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11, color: '#475569', padding: '12px 0', fontStyle: 'italic', textAlign: 'center' }}>暂无{catInfo.label}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ---- 浏览模式：无任何文档时的空白提示 ---- */}
          {viewMode === 'browse' && !searchKeyword && (!stats || stats.totalDocs === 0) && (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📚</div>
              <div style={{ fontSize: 14 }}>从左侧选择能力项，查看和管理相关知识</div>
              <div style={{ fontSize: 12, marginTop: 8, color: '#475569' }}>支持Wiki编辑、外部链接、文件上传</div>
            </div>
          )}

          {/* ---- 能力项详情 ---- */}
          {viewMode === 'capability' && selectedCapItem && (
            <div>
              {/* 面包屑 */}
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('browse')}>知识库</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span>{selectedCapItem.majorCategory}</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>{selectedCapItem.title}</span>
              </div>

              {/* 能力说明卡片 */}
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 16, marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: '#e2e8f0' }}>{selectedCapItem.title}</div>
                  {isAdmin && <button onClick={openEditDescription} style={{ fontSize: 11, color: '#22d3ee', background: 'none', border: '1px solid #22d3ee33', borderRadius: 4, padding: '3px 10px', cursor: 'pointer' }}>
                    {selectedCapDesc ? '编辑说明' : '+ 添加说明'}
                  </button>}
                </div>
                {selectedCapDesc ? (
                  <div>
                    {selectedCapDesc.description && (
                      <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.7, marginBottom: 10 }}>
                        {selectedCapDesc.description}
                      </div>
                    )}
                    {selectedCapDesc.key_technologies && (
                      <div style={{ marginBottom: 8 }}>
                        <span style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>关键技术：</span>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>{selectedCapDesc.key_technologies}</span>
                      </div>
                    )}
                    {Object.keys(selectedCapDesc.level_definitions).length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>等级定义</div>
                        {[1, 2, 3, 4, 5].map(level => {
                          const def = selectedCapDesc.level_definitions[String(level)];
                          if (!def) return null;
                          const colors: Record<number, string> = { 1: '#ef4444', 2: '#f97316', 3: '#eab308', 4: '#22c55e', 5: '#06b6d4' };
                          return (
                            <div key={level} style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 2 }}>
                              <span style={{ fontSize: 10, fontWeight: 700, color: colors[level], width: 14 }}>{level}</span>
                              <span style={{ fontSize: 11, color: '#94a3b8' }}>{def}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {selectedCapDesc.typical_cases && (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600, marginBottom: 4 }}>典型案例</div>
                        <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'pre-wrap' }}>{selectedCapDesc.typical_cases}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, color: '#475569' }}>暂无能力说明，点击右上角添加</div>
                )}
              </div>

              {/* 关联文档列表（按知识分类分组） */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1' }}>关联文档 ({docs.length})</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {isAdmin && <button onClick={openCreateWiki} style={actionBtnStyle('#22d3ee')}>📝 新建Wiki</button>}
                  {isAdmin && <button onClick={openCreateLink} style={actionBtnStyle('#fb923c')}>🔗 添加链接</button>}
                  {isAdmin && <button onClick={openFileUpload} style={actionBtnStyle('#a78bfa')}>📎 上传文件</button>}
                </div>
              </div>
              {docs.length === 0 ? (
                <div style={{ padding: 30, textAlign: 'center', color: '#475569', fontSize: 12, background: '#1e293b', borderRadius: 8 }}>
                  暂无关联文档，点击上方按钮添加
                </div>
              ) : (
                Object.entries(KNOWLEDGE_CATEGORIES).map(([catKey, catInfo]) => {
                  const catDocs = docs.filter(d => (d.knowledge_category || 'reference') === catKey);
                  if (catDocs.length === 0) return null;
                  return (
                    <div key={catKey} style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: catInfo.color, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                        {catInfo.icon} {catInfo.label} ({catDocs.length})
                      </div>
                      {catDocs.map(doc => (
                        <DocCard key={doc.id} doc={doc} onClick={() => { setSelectedDoc(doc); setViewMode('doc-view'); }} onDelete={deleteDoc} onEdit={() => openEditDoc(doc)} onDownload={doc.file_storage_path ? () => downloadFile(doc) : undefined} isAdmin={isAdmin} />
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ---- 文档查看 ---- */}
          {viewMode === 'doc-view' && selectedDoc && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('browse')}>知识库</span>
                {selectedCapabilityId && (<><span style={{ margin: '0 4px' }}>›</span><span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('capability')}>{selectedCapItem?.title}</span></>)}
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>{selectedDoc.title}</span>
              </div>
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 16 }}>{docTypeIcon(selectedDoc.doc_type)}</span>
                    <span style={{ fontSize: 16, fontWeight: 700, color: '#e2e8f0' }}>{selectedDoc.title}</span>
                    <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: '#334155', color: '#94a3b8' }}>{selectedDoc.doc_type}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {selectedDoc.external_url && (
                      <a href={selectedDoc.external_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, color: '#22d3ee', textDecoration: 'none', padding: '3px 10px', border: '1px solid #22d3ee33', borderRadius: 4 }}>
                        打开原文 ↗
                      </a>
                    )}
                    {selectedDoc.file_storage_path && (
                      <button onClick={() => downloadFile(selectedDoc)} style={{ fontSize: 11, color: '#a78bfa', background: 'none', border: '1px solid #a78bfa33', borderRadius: 4, padding: '3px 10px', cursor: 'pointer' }}>
                        下载原文件
                      </button>
                    )}
                    {isAdmin && <button onClick={() => openEditDoc(selectedDoc)} style={{ fontSize: 11, color: '#fb923c', background: 'none', border: '1px solid #fb923c33', borderRadius: 4, padding: '3px 10px', cursor: 'pointer' }}>
                      编辑
                    </button>}
                  </div>
                </div>
                {/* 元信息 */}
                <div style={{ display: 'flex', gap: 12, marginBottom: 12, fontSize: 10, color: '#64748b' }}>
                  {selectedDoc.created_by && <span>创建人: {selectedDoc.created_by}</span>}
                  <span>更新: {new Date(selectedDoc.updated_at).toLocaleString()}</span>
                  {selectedDoc.file_original_name && <span>原文件: {selectedDoc.file_original_name}</span>}
                  {selectedDoc.file_size && <span>大小: {(selectedDoc.file_size / 1024).toFixed(1)}KB</span>}
                </div>
                {/* 内容渲染 */}
                {selectedDoc.content ? (
                  <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.8 }} dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(selectedDoc.content) }} />
                ) : selectedDoc.external_url ? (
                  <div style={{ padding: 20, textAlign: 'center' }}>
                    <a href={selectedDoc.external_url} target="_blank" rel="noopener noreferrer" style={{ color: '#22d3ee', fontSize: 13 }}>
                      点击查看外部文档 ↗
                    </a>
                  </div>
                ) : selectedDoc.file_storage_path ? (
                  <div style={{ padding: 24, textAlign: 'center', background: 'rgba(30,41,59,0.6)', borderRadius: 8, border: '1px solid rgba(148,163,184,0.1)' }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>📄</div>
                    <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 4 }}>
                      {selectedDoc.doc_type === 'file'
                        ? '此文件为扫描件/图片型PDF，无法提取文字内容'
                        : '此文件无法提取文字内容'}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>请下载原文件查看</div>
                    <button onClick={() => downloadFile(selectedDoc)} style={{
                      fontSize: 12, color: '#a78bfa', background: 'rgba(167,139,250,0.08)',
                      border: '1px solid rgba(167,139,250,0.25)', borderRadius: 6, padding: '6px 20px',
                      cursor: 'pointer', fontWeight: 500,
                    }}>
                      下载原文件
                    </button>
                  </div>
                ) : (
                  <div style={{ color: '#475569', fontSize: 12 }}>暂无内容</div>
                )}
                {/* 标签 */}
                {selectedDoc.tags.length > 0 && (
                  <div style={{ marginTop: 16, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {selectedDoc.tags.map(tag => (
                      <span key={tag} style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: '#334155', color: '#94a3b8' }}>{tag}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---- Wiki编辑 / 创建 ---- */}
          {(viewMode === 'doc-create' || viewMode === 'doc-edit') && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => selectedCapabilityId ? setViewMode('capability') : setViewMode('browse')}>返回</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>{viewMode === 'doc-create' ? '新建Wiki' : '编辑Wiki'}</span>
              </div>
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 16 }}>
                {/* 标题 */}
                <input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="文档标题" style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 14, fontWeight: 600, marginBottom: 12, outline: 'none' }} />
                {/* 内容编辑器 */}
                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4, fontWeight: 600 }}>Markdown编辑</div>
                    <textarea value={editContent} onChange={e => setEditContent(e.target.value)} placeholder="输入Markdown内容..." style={{ width: '100%', height: 360, padding: 10, borderRadius: 6, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 12, lineHeight: 1.6, fontFamily: 'monospace', outline: 'none', resize: 'vertical' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4, fontWeight: 600 }}>预览</div>
                    <div style={{ height: 360, overflowY: 'auto', padding: 10, borderRadius: 6, border: '1px solid #334155', background: '#0f172a', fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }} dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(editContent || '*预览区域*') }} />
                  </div>
                </div>
                {/* 关联能力项、密级、标签 */}
                <DocMetaEditor
                  categories={categories}
                  linkedCapabilities={editLinkedCapabilities}
                  onLinkedCapabilitiesChange={setEditLinkedCapabilities}
                  securityLevel={editSecurityLevel}
                  onSecurityLevelChange={setEditSecurityLevel}
                  tags={editTags}
                  onTagsChange={setEditTags}
                  tagInput={tagInput}
                  onTagInputChange={setTagInput}
                  knowledgeCategory={editKnowledgeCategory}
                  onKnowledgeCategoryChange={setEditKnowledgeCategory}
                />
                {/* 操作按钮 */}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                  <button onClick={() => selectedCapabilityId ? setViewMode('capability') : setViewMode('browse')} style={{ padding: '6px 16px', borderRadius: 6, border: '1px solid #334155', background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>取消</button>
                  <button onClick={saveWiki} disabled={saving || !editTitle.trim() || !editLinkedCapabilities.length || !editKnowledgeCategory} style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: '#22d3ee', color: '#0f172a', fontSize: 12, fontWeight: 600, cursor: saving ? 'wait' : 'pointer', opacity: saving || !editTitle.trim() || !editLinkedCapabilities.length || !editKnowledgeCategory ? 0.6 : 1 }}>
                    {saving ? '保存中...' : '保存'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---- 外部链接创建 ---- */}
          {viewMode === 'link-create' && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('capability')}>返回</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>添加外部链接</span>
              </div>
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 16 }}>
                <input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="链接标题" style={inputStyle} />
                <input value={editExternalUrl} onChange={e => setEditExternalUrl(e.target.value)} placeholder="https://..." style={inputStyle} />
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>来源平台</label>
                  <select value={editPlatform} onChange={e => setEditPlatform(e.target.value)} style={selectStyle}>
                    <option value="feishu">飞书</option>
                    <option value="dingtalk">钉钉</option>
                    <option value="other">其他</option>
                  </select>
                </div>
                <DocMetaEditor
                  categories={categories} linkedCapabilities={editLinkedCapabilities} onLinkedCapabilitiesChange={setEditLinkedCapabilities}
                  securityLevel={editSecurityLevel} onSecurityLevelChange={setEditSecurityLevel}
                  tags={editTags} onTagsChange={setEditTags} tagInput={tagInput} onTagInputChange={setTagInput}
                  knowledgeCategory={editKnowledgeCategory} onKnowledgeCategoryChange={setEditKnowledgeCategory}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                  <button onClick={() => setViewMode('capability')} style={{ padding: '6px 16px', borderRadius: 6, border: '1px solid #334155', background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>取消</button>
                  <button onClick={saveLink} disabled={saving || !editExternalUrl.trim() || !editLinkedCapabilities.length || !editKnowledgeCategory} style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: '#fb923c', color: '#0f172a', fontSize: 12, fontWeight: 600, cursor: saving ? 'wait' : 'pointer', opacity: saving || !editExternalUrl.trim() || !editLinkedCapabilities.length || !editKnowledgeCategory ? 0.6 : 1 }}>
                    {saving ? '保存中...' : '保存链接'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---- 文件上传 ---- */}
          {viewMode === 'file-upload' && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('capability')}>返回</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>上传文件</span>
              </div>
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 16 }}>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>选择文件（支持 .docx / .md / .pdf，最大50MB）</label>
                  <input
                    type="file"
                    accept=".docx,.md,.markdown,.pdf"
                    onChange={e => { const f = e.target.files?.[0]; if (f) setUploadFile(f); }}
                    style={{ fontSize: 12, color: '#e2e8f0' }}
                  />
                  {uploadFile && (
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                      已选择: {uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)}KB)
                    </div>
                  )}
                </div>
                <input value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="文档标题（留空使用文件名）" style={inputStyle} />
                <DocMetaEditor
                  categories={categories} linkedCapabilities={editLinkedCapabilities} onLinkedCapabilitiesChange={setEditLinkedCapabilities}
                  securityLevel={editSecurityLevel} onSecurityLevelChange={setEditSecurityLevel}
                  tags={editTags} onTagsChange={setEditTags} tagInput={tagInput} onTagInputChange={setTagInput}
                  knowledgeCategory={editKnowledgeCategory} onKnowledgeCategoryChange={setEditKnowledgeCategory}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
                  <button onClick={() => setViewMode('capability')} style={{ padding: '6px 16px', borderRadius: 6, border: '1px solid #334155', background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>取消</button>
                  <button onClick={handleFileUpload} disabled={uploading || !uploadFile || !editLinkedCapabilities.length || !editKnowledgeCategory} style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: '#a78bfa', color: '#0f172a', fontSize: 12, fontWeight: 600, cursor: uploading ? 'wait' : 'pointer', opacity: uploading || !uploadFile || !editLinkedCapabilities.length || !editKnowledgeCategory ? 0.6 : 1 }}>
                    {uploading ? '上传中...' : '上传并提取'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ---- 能力说明编辑 ---- */}
          {viewMode === 'description-edit' && selectedCapItem && (
            <div>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', color: '#22d3ee' }} onClick={() => setViewMode('capability')}>返回</span>
                <span style={{ margin: '0 4px' }}>›</span>
                <span style={{ color: '#e2e8f0' }}>编辑能力说明 - {selectedCapItem.title}</span>
              </div>
              <div style={{ background: '#1e293b', borderRadius: 10, padding: 16 }}>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4, fontWeight: 600 }}>能力说明</label>
                  <textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} placeholder="描述该能力项的含义、范围、价值..." rows={4} style={{ ...textareaStyle, height: 80 }} />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4, fontWeight: 600 }}>关键技术/工具</label>
                  <input value={editKeyTech} onChange={e => setEditKeyTech(e.target.value)} placeholder="如: TensorFlow, PyTorch, Hadoop..." style={inputStyle} />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4, fontWeight: 600 }}>等级定义</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {[1, 2, 3, 4, 5].map(level => {
                      const colors: Record<number, string> = { 1: '#ef4444', 2: '#f97316', 3: '#eab308', 4: '#22c55e', 5: '#06b6d4' };
                      return (
                        <div key={level} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: colors[level], width: 16 }}>{level}</span>
                          <input
                            value={editLevelDefs[String(level)] || ''}
                            onChange={e => setEditLevelDefs(prev => ({ ...prev, [level]: e.target.value }))}
                            placeholder={RATING_DESCRIPTIONS[level]}
                            style={{ flex: 1, ...inputStyle }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4, fontWeight: 600 }}>典型案例</label>
                  <textarea value={editTypicalCases} onChange={e => setEditTypicalCases(e.target.value)} placeholder="典型项目案例或应用场景..." rows={3} style={{ ...textareaStyle, height: 60 }} />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>密级</label>
                  <select value={editSecurityLevel} onChange={e => setEditSecurityLevel(e.target.value)} style={selectStyle}>
                    <option value="internal">内部</option>
                    <option value="public">公开</option>
                    <option value="confidential">机密</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button onClick={() => setViewMode('capability')} style={{ padding: '6px 16px', borderRadius: 6, border: '1px solid #334155', background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>取消</button>
                  <button onClick={saveDescription} disabled={saving} style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: '#a78bfa', color: '#0f172a', fontSize: 12, fontWeight: 600, cursor: saving ? 'wait' : 'pointer', opacity: saving ? 0.6 : 1 }}>
                    {saving ? '保存中...' : '保存说明'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ===== 子组件 =====

/** 文档卡片 */
function DocCard({ doc, onClick, onDelete, onEdit, onDownload, isAdmin: showActions }: {
  doc: KnowledgeDoc; onClick: () => void; onDelete: (id: string) => void; onEdit?: () => void; onDownload?: () => void; isAdmin?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const platformLabels: Record<string, string> = { feishu: '飞书', dingtalk: '钉钉', other: '外部' };
  const catInfo = KNOWLEDGE_CATEGORIES[doc.knowledge_category || 'reference'];
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ padding: '10px 14px', borderRadius: 8, background: hover ? '#1e293bee' : '#1e293b', marginBottom: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, border: '1px solid', borderColor: hover ? '#334155' : 'transparent', transition: 'all 0.15s' }}
    >
      <span style={{ fontSize: 16 }}>{docTypeIcon(doc.doc_type)}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{doc.title}</span>
          {catInfo && (
            <span style={{ fontSize: 9, color: catInfo.color, background: `${catInfo.color}18`, borderRadius: 4, padding: '1px 6px', fontWeight: 500, flexShrink: 0, whiteSpace: 'nowrap' }}>{catInfo.icon} {catInfo.label}</span>
          )}
        </div>
        <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
          {doc.doc_type === 'link' && doc.platform && `${platformLabels[doc.platform] || '外部'} · `}
          {doc.doc_type === 'extracted' && doc.file_original_name && `${doc.file_original_name} · `}
          {new Date(doc.updated_at).toLocaleDateString()}
          {doc.tags.length > 0 && ` · ${doc.tags.slice(0, 3).join(', ')}`}
        </div>
      </div>
      {hover && showActions && (
        <div style={{ display: 'flex', gap: 4 }} onClick={e => e.stopPropagation()}>
          {onDownload && <button onClick={onDownload} style={miniBtnStyle}>⬇</button>}
          {onEdit && <button onClick={onEdit} style={miniBtnStyle}>✏</button>}
          <button onClick={() => { if (confirm('确认删除？')) onDelete(doc.id); }} style={miniBtnStyle}>✕</button>
        </div>
      )}
    </div>
  );
}

/** 文档元信息编辑器（关联能力项+密级+标签） */
function DocMetaEditor({ categories, linkedCapabilities, onLinkedCapabilitiesChange, securityLevel, onSecurityLevelChange, tags, onTagsChange, tagInput, onTagInputChange, knowledgeCategory, onKnowledgeCategoryChange }: {
  categories: Category[]; linkedCapabilities: string[]; onLinkedCapabilitiesChange: (v: string[]) => void;
  securityLevel: string; onSecurityLevelChange: (v: string) => void;
  tags: string[]; onTagsChange: (v: string[]) => void; tagInput: string; onTagInputChange: (v: string) => void;
  knowledgeCategory: string; onKnowledgeCategoryChange: (v: string) => void;
}) {
  const [expandedMajor, setExpandedMajor] = useState<string | null>(null);
  const majorCategories = [...new Set(categories.map(c => c.majorCategory))];

  return (
    <div style={{ marginTop: 14, padding: 12, borderRadius: 6, background: '#0f172a', border: '1px solid #1e293b' }}>
      {/* 知识分类 */}
      <div style={{ marginBottom: 10 }}>
        <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>知识分类 <span style={{ color: '#f87171' }}>*</span></label>
        <select value={knowledgeCategory} onChange={e => onKnowledgeCategoryChange(e.target.value)} style={selectStyle}>
          {Object.entries(KNOWLEDGE_CATEGORIES).map(([key, info]) => (
            <option key={key} value={key}>{info.icon} {info.label}</option>
          ))}
        </select>
      </div>
      {/* 关联能力项 */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, marginBottom: 6 }}>关联能力项 <span style={{ color: '#f87171' }}>*</span> ({linkedCapabilities.length})</div>
        {majorCategories.map(major => {
          const cats = categories.filter(c => c.majorCategory === major);
          const isExpanded = expandedMajor === major;
          const selectedInMajor = linkedCapabilities.filter(id => cats.some(c => c.items.some(i => i.id === id))).length;
          return (
            <div key={major} style={{ marginBottom: 4 }}>
              <div onClick={() => setExpandedMajor(isExpanded ? null : major)} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', padding: '2px 4px', borderRadius: 4, background: isExpanded ? '#1e293b' : 'transparent' }}>
                <span style={{ fontSize: 9, color: '#64748b' }}>{isExpanded ? '▼' : '▶'}</span>
                <span style={{ fontSize: 11, color: '#cbd5e1' }}>{major}</span>
                {selectedInMajor > 0 && <span style={{ fontSize: 10, color: '#22d3ee' }}>({selectedInMajor})</span>}
              </div>
              {isExpanded && cats.map(cat => (
                <div key={cat.name} style={{ paddingLeft: 16, marginTop: 2 }}>
                  <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600, marginBottom: 2 }}>{cat.name}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                    {cat.items.map(item => {
                      const selected = linkedCapabilities.includes(item.id);
                      return (
                        <span
                          key={item.id}
                          onClick={() => {
                            onLinkedCapabilitiesChange(
                              selected ? linkedCapabilities.filter(id => id !== item.id) : [...linkedCapabilities, item.id]
                            );
                          }}
                          style={{ fontSize: 10, padding: '1px 6px', borderRadius: 3, cursor: 'pointer', background: selected ? '#22d3ee22' : '#1e293b', color: selected ? '#22d3ee' : '#64748b', border: `1px solid ${selected ? '#22d3ee44' : 'transparent'}`, transition: 'all 0.1s' }}
                        >
                          {item.title}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {/* 密级 */}
      <div style={{ marginBottom: 10 }}>
        <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>密级</label>
        <select value={securityLevel} onChange={e => onSecurityLevelChange(e.target.value)} style={selectStyle}>
          <option value="internal">内部</option>
          <option value="public">公开</option>
          <option value="confidential">机密</option>
        </select>
      </div>
      {/* 标签 */}
      <div>
        <label style={{ fontSize: 11, color: '#94a3b8', display: 'block', marginBottom: 4 }}>标签</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
          {tags.map(tag => (
            <span key={tag} style={{ fontSize: 10, padding: '1px 8px', borderRadius: 4, background: '#334155', color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: 4 }}>
              {tag}
              <span onClick={() => onTagsChange(tags.filter(t => t !== tag))} style={{ cursor: 'pointer', color: '#94a3b8' }}>✕</span>
            </span>
          ))}
        </div>
        <input
          value={tagInput}
          onChange={e => onTagInputChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && tagInput.trim()) {
              e.preventDefault();
              if (!tags.includes(tagInput.trim())) onTagsChange([...tags, tagInput.trim()]);
              onTagInputChange('');
            }
          }}
          placeholder="输入标签后回车"
          style={{ ...inputStyle, fontSize: 11 }}
        />
      </div>
    </div>
  );
}

// ===== 样式常量 =====
const inputStyle: React.CSSProperties = { width: '100%', padding: '6px 10px', borderRadius: 6, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 12, outline: 'none', marginBottom: 10 };
const selectStyle: React.CSSProperties = { padding: '4px 8px', borderRadius: 6, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 12, outline: 'none' };
const textareaStyle: React.CSSProperties = { width: '100%', padding: 8, borderRadius: 6, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical', lineHeight: 1.6 };
const miniBtnStyle: React.CSSProperties = { width: 22, height: 22, borderRadius: 4, border: 'none', background: '#334155', color: '#94a3b8', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' };

function actionBtnStyle(color: string): React.CSSProperties {
  return { fontSize: 11, color, background: 'none', border: `1px solid ${color}33`, borderRadius: 4, padding: '3px 10px', cursor: 'pointer' };
}

function docTypeIcon(type: string): string {
  switch (type) { case 'wiki': return '📝'; case 'extracted': return '📄'; case 'link': return '🔗'; case 'file': return '📎'; default: return '📄'; }
}
