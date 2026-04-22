'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { interviewApi } from '../api';
import { downloadFile } from '@/lib/api';
import '../interview.css';
import { renderMarkdownToHtml } from '@/lib/markdown';
import { useAuth } from '@/hooks/use-auth';
import type { InterviewRecord } from '@/lib/types';

// === 打分表数据解析 ===
interface ScoreRow {
  seq: number;
  dimension: string;
  name: string;
  score: number;
  level: string;
  basis: string;
}

interface ScoreGroup {
  dimension: string;
  items: ScoreRow[];
  avgScore: number;
}

function parseScoreTable(md: string): { groups: ScoreGroup[]; note: string } {
  if (!md) return { groups: [], note: '' };

  const rows: ScoreRow[] = [];
  let note = '';

  // 解析备注
  const noteMatch = md.match(/###\s*备注[\s\S]*$/);
  if (noteMatch) {
    note = noteMatch[0].replace(/^###\s*备注\s*/, '').trim();
  } else {
    const blockquoteMatch = md.match(/&gt;\s*\*\*备注\*\*[\s\S]*$/);
    if (blockquoteMatch) {
      note = blockquoteMatch[0].replace(/^&gt;\s*\*\*备注\*\*[:：]?\s*/, '').trim();
    }
  }

  // 解析表格行
  const lines = md.split('\n');
  for (const line of lines) {
    const cells = line.split('|').map(c => c.trim()).filter(c => c && c !== '---' && !c.match(/^-+$/));
    if (cells.length >= 5) {
      const seq = parseInt(cells[0], 10);
      if (!isNaN(seq) && seq > 0) {
        const scoreStr = cells[3].trim();
        const score = parseFloat(scoreStr);
        rows.push({
          seq,
          dimension: cells[1].trim(),
          name: cells[2].trim(),
          score: isNaN(score) ? 0 : score,
          level: cells[4].trim(),
          basis: cells[5]?.trim() || '',
        });
      }
    }
  }

  // 按维度分组
  const groupMap: Record<string, ScoreRow[]> = {};
  const dimensionOrder: string[] = [];
  rows.forEach(row => {
    if (!groupMap[row.dimension]) {
      groupMap[row.dimension] = [];
      dimensionOrder.push(row.dimension);
    }
    groupMap[row.dimension].push(row);
  });

  const groups: ScoreGroup[] = dimensionOrder.map(dimension => {
    const items = groupMap[dimension];
    const scored = items.filter(i => i.score > 0);
    const avgScore = scored.length > 0 ? scored.reduce((s, i) => s + i.score, 0) / scored.length : 0;
    return { dimension, items, avgScore: Math.round(avgScore * 10) / 10 };
  });

  return { groups, note };
}

function getScoreColor(score: number): string {
  if (score >= 4) return '#22c55e';
  if (score >= 3) return '#06b6d4';
  if (score >= 2) return '#f39c12';
  if (score >= 1) return '#e67e22';
  return '#ccc';
}

function getScoreBg(score: number): string {
  if (score >= 4) return '#eafaf1';
  if (score >= 3) return '#eafaf1';
  if (score >= 2) return '#fef9e7';
  if (score >= 1) return '#fdedec';
  return '#f8f9fa';
}

// 评分等级简称
function getLevelShort(score: number): string {
  if (score >= 5) return '专家';
  if (score >= 4) return '熟练';
  if (score >= 3) return '应用';
  if (score >= 2) return '了解';
  if (score >= 1) return '未知';
  return '-';
}

export default function RecordsPage() {
  const { authenticated, loading: authLoading } = useAuth();
  const [records, setRecords] = useState<InterviewRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<InterviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<InterviewRecord | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewType, setPreviewType] = useState<'summary' | 'score'>('summary');

  // 编辑模式
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 搜索 - 使用输入缓存+回车确认模式
  const [searchInput, setSearchInput] = useState({ employee: '', department: '', date: '' });
  const [searchActive, setSearchActive] = useState({ employee: '', department: '', date: '' });

  // 打分表折叠状态
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await interviewApi.list();
      if (res.success && res.data) {
        setRecords(res.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadRecords();
    }
  }, [authenticated, authLoading, loadRecords]);

  useEffect(() => {
    const filtered = records.filter((record) => {
      const matchEmployee = !searchActive.employee || record.employee_name.toLowerCase().includes(searchActive.employee.toLowerCase());
      const matchDepartment = !searchActive.department || record.department.toLowerCase().includes(searchActive.department.toLowerCase());
      const matchDate = !searchActive.date || record.interview_date === searchActive.date;
      return matchEmployee && matchDepartment && matchDate;
    });
    setFilteredRecords(filtered);
  }, [records, searchActive]);

  // 回车确认搜索
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, field: 'employee' | 'department' | 'date') => {
    if (e.key === 'Enter') {
      setSearchActive(prev => ({ ...prev, [field]: searchInput[field] }));
    }
  };

  // 日期直接生效
  const handleDateChange = (value: string) => {
    setSearchInput(prev => ({ ...prev, date: value }));
    setSearchActive(prev => ({ ...prev, date: value }));
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这条访谈记录吗？')) return;
    const res = await interviewApi.delete(id);
    if (res.success) {
      await loadRecords();
      setSelectedRecord(null);
    } else {
      alert('删除失败: ' + res.error);
    }
  };

  const handlePreview = (record: InterviewRecord, type: 'summary' | 'score') => {
    setSelectedRecord(record);
    setPreviewType(type);
    setIsEditing(false);
    setEditContent('');
    setCollapsedGroups({});
    setShowPreview(true);
  };

  const handleStartEdit = () => {
    if (!selectedRecord) return;
    const content = previewType === 'summary'
      ? (selectedRecord.summary_md || '')
      : (selectedRecord.score_table_md || '');
    setEditContent(content);
    setIsEditing(true);
  };

  const handleEdit = (record: InterviewRecord, type: 'summary' | 'score') => {
    setSelectedRecord(record);
    setPreviewType(type);
    const content = type === 'summary'
      ? (record.summary_md || '')
      : (record.score_table_md || '');
    setEditContent(content);
    setIsEditing(true);
    setCollapsedGroups({});
    setShowPreview(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditContent('');
  };

  const handleSaveEdit = async () => {
    if (!selectedRecord) return;
    setIsSaving(true);
    try {
      const updateData = previewType === 'summary'
        ? { summaryMd: editContent }
        : { scoreTableMd: editContent };
      const res = await interviewApi.update(selectedRecord.id, updateData);
      if (res.success && res.data) {
        const updatedRecord = res.data;
        setSelectedRecord(updatedRecord);
        setRecords(prev => prev.map(r => r.id === updatedRecord.id ? updatedRecord : r));
        setFilteredRecords(prev => prev.map(r => r.id === updatedRecord.id ? updatedRecord : r));
        setIsEditing(false);
        setEditContent('');
      } else {
        alert('保存失败: ' + (res.error || '未知错误'));
      }
    } catch {
      alert('保存失败，请重试');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownload = (record: InterviewRecord, type: 'summary' | 'score') => {
    if (type === 'summary' && record.summary_md) {
      downloadFile(record.summary_md, `${record.employee_name}_${record.interview_date}_访谈纪要.md`);
    } else if (type === 'score' && record.score_table_md) {
      downloadFile(record.score_table_md, `${record.employee_name}_${record.interview_date}_能力打分表.md`);
    }
  };

  const handleDownloadAudio = async (url: string, fileName: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.click();
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      alert('下载录音失败，请重试');
    }
  };

  const toggleGroup = (dimension: string) => {
    setCollapsedGroups(prev => ({ ...prev, [dimension]: !prev[dimension] }));
  };

  // 解析打分表数据
  const scoreData = useMemo(() => {
    if (!selectedRecord || previewType !== 'score') return null;
    return parseScoreTable(selectedRecord.score_table_md || '');
  }, [selectedRecord, previewType]);

  return (
    <div className="records-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 20px', background: 'rgba(255,255,255,0.95)', flexShrink: 0 }}>
        <h1 style={{ fontSize: '1rem', color: '#2c3e50', fontWeight: 600, margin: 0 }}>访谈记录</h1>
        <div className="header-filters">
          <input
            type="text"
            value={searchInput.employee}
            onChange={(e) => setSearchInput(prev => ({ ...prev, employee: e.target.value }))}
            onKeyDown={(e) => handleSearchKeyDown(e, 'employee')}
            placeholder="姓名 (回车搜索)"
            className="filter-input"
          />
          <input
            type="text"
            value={searchInput.department}
            onChange={(e) => setSearchInput(prev => ({ ...prev, department: e.target.value }))}
            onKeyDown={(e) => handleSearchKeyDown(e, 'department')}
            placeholder="部门 (回车搜索)"
            className="filter-input"
          />
          <input
            type="date"
            value={searchInput.date}
            onChange={(e) => handleDateChange(e.target.value)}
            className="filter-input"
          />
        </div>
      </div>

      <div className="records-table-wrapper">
        {isLoading ? (
          <div className="records-empty">加载中...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="records-empty">暂无访谈记录</div>
        ) : (
          <table className="records-table">
            <thead>
              <tr>
                <th>员工信息</th>
                <th>访谈日期</th>
                <th>状态</th>
                <th>录音</th>
                <th>纪要</th>
                <th>打分表</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((record) => (
                <tr key={record.id}>
                  <td>
                    <div className="employee-info">
                      <span className="emp-name">{record.employee_name}</span>
                      <span className="emp-detail">{record.department} / {record.position}</span>
                    </div>
                  </td>
                  <td className="date-cell">{record.interview_date}</td>
                  <td>
                    <span className={`status-tag ${record.status === 'completed' ? 'done' : 'wip'}`}>
                      {record.status === 'completed' ? '已完成' : '进行中'}
                    </span>
                  </td>
                  <td>
                    {record.audio_zip_path && record.audio_public_url ? (
                      <div className="action-links">
                        <a href={record.audio_public_url} target="_blank" rel="noopener noreferrer" className="link-btn">播放</a>
                        <button type="button" className="link-btn" onClick={() => handleDownloadAudio(record.audio_public_url!, `${record.employee_name}_${record.interview_date}_完整录音.webm`)}>下载</button>
                      </div>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    {record.summary_md ? (
                      <div className="action-links">
                        <button type="button" className="link-btn" onClick={() => handlePreview(record, 'summary')}>查看</button>
                        <button type="button" className="link-btn" onClick={() => handleEdit(record, 'summary')}>编辑</button>
                        <button type="button" className="link-btn" onClick={() => handleDownload(record, 'summary')}>下载</button>
                      </div>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    {record.score_table_md ? (
                      <div className="action-links">
                        <button type="button" className="link-btn" onClick={() => handlePreview(record, 'score')}>查看</button>
                        <button type="button" className="link-btn" onClick={() => handleEdit(record, 'score')}>编辑</button>
                        <button type="button" className="link-btn" onClick={() => handleDownload(record, 'score')}>下载</button>
                      </div>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td>
                    <button type="button" className="link-btn danger" onClick={() => handleDelete(record.id)}>删除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 预览/编辑弹窗 */}
      {showPreview && selectedRecord && (
        <div className="preview-overlay" onClick={() => { if (!isEditing) setShowPreview(false); }}>
          <div className="preview-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="preview-dialog-header">
              <h2>{previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}</h2>
              <div className="preview-dialog-actions">
                {!isEditing && (
                  <button type="button" className="link-btn" onClick={handleStartEdit}>编辑</button>
                )}
                <button type="button" className="close-btn" onClick={() => setShowPreview(false)}>x</button>
              </div>
            </div>
            {isEditing ? (
              <div className="preview-dialog-body edit-mode">
                <textarea
                  className="edit-textarea"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="请输入内容..."
                />
              </div>
            ) : previewType === 'score' && scoreData && scoreData.groups.length > 0 ? (
              /* 打分表 - 结构化分组展示 */
              <div className="preview-dialog-body score-table-view">
                {/* 评分概览 */}
                <div className="score-overview">
                  {scoreData.groups.filter(g => g.avgScore > 0).map(g => (
                    <div key={g.dimension} className="overview-item" style={{ borderLeftColor: getScoreColor(g.avgScore) }}>
                      <div className="overview-label">{g.dimension}</div>
                      <div className="overview-score" style={{ color: getScoreColor(g.avgScore) }}>
                        {g.avgScore}
                      </div>
                      <div className="overview-level">{getLevelShort(g.avgScore)}</div>
                    </div>
                  ))}
                </div>

                {/* 按维度分组 */}
                {scoreData.groups.map(group => (
                  <div key={group.dimension} className="score-group">
                    <div
                      className="score-group-header"
                      onClick={() => toggleGroup(group.dimension)}
                    >
                      <span className="group-arrow">{collapsedGroups[group.dimension] ? '▸' : '▾'}</span>
                      <span className="group-name">{group.dimension}</span>
                      <span className="group-avg" style={{ color: getScoreColor(group.avgScore) }}>
                        {group.avgScore > 0 ? `${group.avgScore}分` : '未评'}
                      </span>
                      <span className="group-count">{group.items.length}项</span>
                    </div>
                    {!collapsedGroups[group.dimension] && (
                      <div className="score-group-body">
                        {group.items.map(item => (
                          <div
                            key={item.seq}
                            className="score-row"
                            style={{ background: item.score > 0 ? getScoreBg(item.score) : '#f8f9fa' }}
                          >
                            <div className="score-row-main">
                              <span className="score-name">{item.name}</span>
                              <span
                                className="score-badge"
                                style={{
                                  background: item.score > 0 ? getScoreColor(item.score) : '#ddd',
                                  color: item.score > 0 ? '#fff' : '#999',
                                }}
                              >
                                {item.score > 0 ? item.score : '-'}
                              </span>
                              <span className="score-level">{item.level}</span>
                            </div>
                            {item.basis && item.score > 0 && (
                              <div className="score-basis">{item.basis}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* 备注 */}
                {scoreData.note && (
                  <div className="score-note">{scoreData.note}</div>
                )}
              </div>
            ) : (
              /* 纪要 - Markdown渲染 */
              <div className="preview-dialog-body">
                <div
                  dangerouslySetInnerHTML={{
                    __html: renderMarkdownToHtml(
                      previewType === 'summary'
                        ? selectedRecord.summary_md || ''
                        : selectedRecord.score_table_md || ''
                    ),
                  }}
                />
              </div>
            )}
            <div className="preview-dialog-footer">
              {isEditing ? (
                <>
                  <button type="button" className="btn-secondary" onClick={handleCancelEdit} disabled={isSaving}>取消</button>
                  <button type="button" className="btn-primary" onClick={handleSaveEdit} disabled={isSaving}>
                    {isSaving ? '保存中...' : '保存'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn-secondary" onClick={() => setShowPreview(false)}>关闭</button>
                  <button type="button" className="btn-primary" onClick={() => handleDownload(selectedRecord, previewType)}>下载</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
