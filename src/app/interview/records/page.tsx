'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { interviewApi, audioApi } from '../api';
import ManualEntryModal from '@/components/manual-entry-modal';
import { downloadFile } from '@/lib/api';
import { AUTH_TOKEN_KEY } from '@/lib/auth';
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
  if (score >= 5) return '资深';
  if (score >= 4) return '专家';
  if (score >= 3) return '应用';
  if (score >= 2) return '参与';
  if (score >= 1) return '了解';
  return '-';
}

export default function RecordsPage() {
  const { authenticated, loading: authLoading, role } = useAuth();
  const router = useRouter();

  // 只读无权限访问调研管理
  useEffect(() => {
    if (!authLoading && role === 'viewer') {
      router.replace('/');
    }
  }, [authLoading, role, router]);
  const [records, setRecords] = useState<InterviewRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<InterviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<InterviewRecord | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewType, setPreviewType] = useState<'summary' | 'score'>('summary');
  const [showManualEntry, setShowManualEntry] = useState(false);

  // 编辑模式
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 录音上传状态
  const [uploadingRecordId, setUploadingRecordId] = useState<string | null>(null);

  // 提交其他信息
  const [additionalInfoRecordId, setAdditionalInfoRecordId] = useState<string | null>(null);
  const [additionalInfoText, setAdditionalInfoText] = useState('');

  // 更新打分表
  const [updatingScoreRecordId, setUpdatingScoreRecordId] = useState<string | null>(null);
  const [updateScoreStatus, setUpdateScoreStatus] = useState<string>('');

  // 搜索 - 使用输入缓存+回车确认模式
  const [searchInput, setSearchInput] = useState({ employee: '', department: '', date: '' });
  const [searchActive, setSearchActive] = useState({ employee: '', department: '', date: '' });

  // 打分表折叠状态
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // 全屏状态
  const [isFullscreen, setIsFullscreen] = useState(false);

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

  // 提交其他信息
  const handleOpenAdditionalInfo = (record: InterviewRecord) => {
    setAdditionalInfoRecordId(record.id);
    setAdditionalInfoText(record.additional_info || '');
  };

  const handleSaveAdditionalInfo = async () => {
    if (!additionalInfoRecordId) return;
    try {
      const res = await interviewApi.update(additionalInfoRecordId, { additionalInfo: additionalInfoText });
      if (res.success) {
        setRecords(prev => prev.map(r => r.id === additionalInfoRecordId ? { ...r, additional_info: additionalInfoText } : r));
        setAdditionalInfoRecordId(null);
      } else {
        alert('保存失败: ' + (res.error || '未知错误'));
      }
    } catch (err) {
      alert('保存失败: ' + (err instanceof Error ? err.message : '网络错误'));
    }
  };

  // 更新打分表
  const handleUpdateScore = async (record: InterviewRecord) => {
    // 如果没有纪要也没有录音，前端提前拦截
    if (!record.summary_md && !record.audio_zip_path) {
      alert('该记录没有访谈纪要和录音，无法更新打分表。请先上传录音或录入访谈纪要。');
      return;
    }
    // 二次确认
    const hasExistingScore = !!record.score_table_md;
    const confirmed = window.confirm(
      hasExistingScore
        ? '将重新生成打分表，已有内容会被覆盖，是否继续？'
        : '确认生成打分表？'
    );
    if (!confirmed) return;

    setUpdatingScoreRecordId(record.id);
    setUpdateScoreStatus(record.summary_md ? '正在生成打分表...' : '正在从录音自动生成纪要...');
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const response = await fetch('/api/generate/update-score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ recordId: record.id }),
      });

      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法读取响应流');

      const decoder = new TextDecoder();
      let buffer = '';
      let scoreTableMd = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'status') {
              setUpdateScoreStatus(data.message);
            } else if (data.type === 'summary_chunk') {
              // 纪要自动生成时的进度
              setUpdateScoreStatus(`正在自动生成纪要...`);
            } else if (data.type === 'score_chunk') {
              scoreTableMd += data.content;
              setUpdateScoreStatus(`正在生成打分表... ${scoreTableMd.length}字`);
            } else if (data.type === 'complete') {
              scoreTableMd = data.scoreTableMd || scoreTableMd;
            } else if (data.type === 'error') {
              throw new Error(data.error || '生成失败');
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && !parseErr.message.includes('JSON')) throw parseErr;
          }
        }
      }

      // 刷新列表
      await loadRecords();
      setUpdateScoreStatus('打分表更新完成！');
      setTimeout(() => {
        setUpdatingScoreRecordId(null);
        setUpdateScoreStatus('');
      }, 1500);
    } catch (err) {
      setUpdateScoreStatus(`更新失败: ${err instanceof Error ? err.message : '网络错误'}`);
      setTimeout(() => {
        setUpdatingScoreRecordId(null);
        setUpdateScoreStatus('');
      }, 3000);
    }
  };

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

  const handleUploadAudio = async (record: InterviewRecord) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*,.webm,.mp3,.wav,.m4a,.ogg,.flac';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      // 文件大小检查 (50MB)
      if (file.size > 50 * 1024 * 1024) {
        alert('录音文件不能超过50MB');
        return;
      }
      setUploadingRecordId(record.id);
      try {
        const result = await audioApi.upload(file, record.id, 'complete');
        if (result.success) {
          alert('录音上传成功，可以使用"更新打分表"生成评分');
          await loadRecords();
        } else {
          alert('录音上传失败: ' + (result.error || '未知错误'));
        }
      } catch (err) {
        alert('录音上传异常: ' + (err instanceof Error ? err.message : '网络错误'));
      } finally {
        setUploadingRecordId(null);
      }
    };
    input.click();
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
    setIsFullscreen(false);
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
        : { scoreTableMd: editContent, detectManualOverrides: true };
      const res = await interviewApi.update(selectedRecord.id, updateData);
      if (res.success) {
        // 保存成功后重新加载完整列表
        // PUT返回的数据不含audio_public_url等虚拟字段，直接替换会导致录音显示丢失
        await loadRecords();
        // 同步更新选中记录的显示内容
        const field = previewType === 'summary' ? 'summary_md' : 'score_table_md';
        setSelectedRecord(prev => prev ? { ...prev, [field]: editContent } : prev);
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

  const handleUpdateField = async (id: string, field: 'department' | 'position', value: string) => {
    try {
      await interviewApi.update(id, { [field]: value });
      setRecords(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
    } catch { alert('更新失败'); }
  };

  const handleToggleActive = async (record: InterviewRecord) => {
    const newActive = record.active === false;
    const confirmMsg = newActive ? `确认将 ${record.employee_name} 标记为在职？` : `确认将 ${record.employee_name} 标记为离职？离职后不计入公司评分。`;
    if (!confirm(confirmMsg)) return;
    try {
      await interviewApi.update(record.id, { active: newActive });
      setRecords(prev => prev.map(r => r.id === record.id ? ({ ...r, active: newActive } as InterviewRecord) : r));
      alert(newActive ? '已标记为在职' : '已标记为离职');
    } catch { alert('操作失败'); }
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
        <button onClick={() => setShowManualEntry(true)} style={{ marginLeft: 12, padding: '4px 12px', fontSize: '0.8rem', background: '#3498db', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}>手动录入</button>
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
                <th style={{ textAlign: 'center' }}>打分表</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((record) => (
                <tr key={record.id} style={{ opacity: record.active === false ? 0.5 : 1 }}>
                  <td>
                    <div className="employee-info">
                      <div>
                        <span className="emp-name">{record.employee_name}</span>
                        {record.active === false && <span style={{ marginLeft: 6, fontSize: 11, color: '#ef4444', border: '1px solid #ef4444', borderRadius: 3, padding: '0 4px' }}>已离职</span>}
                      </div>
                      <span className="emp-detail" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>{record.department} / {record.position}
                        <button type="button" onClick={() => { const d = prompt('部门', record.department || ''); if (d !== null && d !== record.department) handleUpdateField(record.id, 'department', d); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: 12, padding: 0 }} title="编辑部门">✎</button>
                        <button type="button" onClick={() => { const p = prompt('岗位', record.position || ''); if (p !== null && p !== record.position) handleUpdateField(record.id, 'position', p); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', fontSize: 12, padding: 0 }} title="编辑岗位">✎</button>
                      </span>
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
                      <button type="button" className="link-btn" onClick={() => handleUploadAudio(record)} disabled={uploadingRecordId === record.id} style={{ opacity: uploadingRecordId === record.id ? 0.5 : 1 }}>
                        {uploadingRecordId === record.id ? '上传中...' : '上传'}
                      </button>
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
                    <div className="action-links">
                      {record.score_table_md ? (
                        <>
                          <button type="button" className="link-btn" onClick={() => handlePreview(record, 'score')}>查看</button>
                          <button type="button" className="link-btn" onClick={() => handleEdit(record, 'score')}>编辑</button>
                          <button type="button" className="link-btn" onClick={() => handleDownload(record, 'score')}>下载</button>
                        </>
                      ) : (
                        <span className="text-muted">未生成</span>
                      )}
                      <button type="button" className="link-btn" style={{ color: '#f59e0b' }} onClick={() => handleOpenAdditionalInfo(record)} title="提交其他补充信息，用于更新打分表">
                        补充信息{record.additional_info ? '✓' : ''}
                      </button>
                      <button type="button" className="link-btn" style={{ color: '#22c55e' }} onClick={() => handleUpdateScore(record)} disabled={!!updatingScoreRecordId} title="基于纪要和补充信息重新生成打分表">
                        更新打分表
                      </button>
                    </div>
                  </td>
                  <td>
                    {record.active !== false && (
                      <button type="button" className="link-btn" style={{ color: '#9ca3af' }} onClick={() => handleToggleActive(record)} title="标记为已离职，不计入公司评分">离职</button>
                    )}
                    {record.active === false && (
                      <button type="button" className="link-btn" style={{ color: '#22c55e' }} onClick={() => handleToggleActive(record)} title="恢复为在职">恢复在职</button>
                    )}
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
        <div className="preview-overlay" onClick={() => { if (!isEditing) { setShowPreview(false); setIsFullscreen(false); } }}>
          <div className={`preview-dialog${isFullscreen ? ' preview-dialog-fullscreen' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="preview-dialog-header">
              <h2>{previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}</h2>
              <div className="preview-dialog-actions">
                {!isEditing && (
                  <button type="button" className="link-btn" onClick={handleStartEdit}>编辑</button>
                )}
                <button type="button" className="fullscreen-btn" onClick={() => setIsFullscreen(f => !f)} title={isFullscreen ? '退出全屏' : '全屏'}>
                  {isFullscreen ? '✕' : '⛶'}
                </button>
                <button type="button" className="close-btn" onClick={() => { setShowPreview(false); setIsFullscreen(false); }}>x</button>
              </div>
            </div>
            <div className="preview-dialog-subheader">
              <span className="subheader-name">{selectedRecord.employee_name}</span>
              <span className="subheader-sep">|</span>
              <span className="subheader-detail">{selectedRecord.department} / {selectedRecord.position}</span>
              <span className="subheader-sep">|</span>
              <span className="subheader-detail">{selectedRecord.interview_date}</span>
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

      {/* 提交其他信息弹窗 */}
      {additionalInfoRecordId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
          onClick={() => setAdditionalInfoRecordId(null)}>
          <div style={{ background: '#1e293b', borderRadius: 12, width: 560, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(148,163,184,0.15)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#f1f5f9', fontSize: 15, fontWeight: 600, margin: 0 }}>提交其他信息</h3>
              <button onClick={() => setAdditionalInfoRecordId(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ padding: '16px 20px', flex: 1 }}>
              <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 8 }}>
                补充与该员工能力评估相关的其他信息（如项目经历、技术特长、行业经验等），将用于更新打分表
              </div>
              <textarea
                value={additionalInfoText}
                onChange={(e) => setAdditionalInfoText(e.target.value)}
                placeholder="请输入补充信息，例如：&#10;- 该员工在XX项目中独立完成了微服务架构设计&#10;- 具备3年Python开发经验，熟悉Django/Flask&#10;- 主导过2个等保三级项目的安全评估工作"
                style={{
                  width: '100%', minHeight: 240, padding: 12, borderRadius: 8,
                  border: '1px solid rgba(148,163,184,0.2)', background: '#0f172a',
                  color: '#e2e8f0', fontSize: 13, lineHeight: 1.7, resize: 'vertical',
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <div style={{ padding: '12px 20px', borderTop: '1px solid rgba(148,163,184,0.15)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => setAdditionalInfoRecordId(null)} style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)', background: 'transparent', color: '#94a3b8', cursor: 'pointer', fontSize: 13 }}>
                取消
              </button>
              <button onClick={handleSaveAdditionalInfo} style={{ padding: '8px 20px', borderRadius: 6, border: 'none', background: '#3b82f6', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 更新打分表进度弹窗 */}
      {updatingScoreRecordId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#1e293b', borderRadius: 12, padding: '32px 40px', textAlign: 'center', minWidth: 320 }}>
            <div style={{ marginBottom: 16 }}>
              {!updateScoreStatus.includes('完成') && !updateScoreStatus.includes('失败') ? (
                <div style={{ width: 40, height: 40, border: '3px solid rgba(148,163,184,0.2)', borderTopColor: '#3b82f6', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto' }} />
              ) : updateScoreStatus.includes('完成') ? (
                <div style={{ fontSize: 32, color: '#22c55e' }}>✓</div>
              ) : (
                <div style={{ fontSize: 32, color: '#ef4444' }}>✕</div>
              )}
            </div>
            <div style={{ color: '#f1f5f9', fontSize: 14, fontWeight: 500 }}>{updateScoreStatus}</div>
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {/* 手动录入弹窗 */}
      {showManualEntry && (
        <ManualEntryModal
          open={showManualEntry}
          onClose={() => setShowManualEntry(false)}
          onSaved={() => { setShowManualEntry(false); loadRecords(); }}
        />
      )}
    </div>
  );
}
