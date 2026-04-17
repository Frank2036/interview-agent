'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { interviewApi, audioApi, downloadFile } from '@/lib/api';
import { renderMarkdownToHtml } from '@/lib/markdown';
import type { InterviewRecord, InterviewAudio } from '@/lib/types';

export default function RecordsPage() {
  const [records, setRecords] = useState<InterviewRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<InterviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<InterviewRecord | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewType, setPreviewType] = useState<'summary' | 'score'>('summary');

  // 编辑模式相关状态
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 录音相关状态
  const [recordAudios, setRecordAudios] = useState<Record<string, InterviewAudio[]>>({});
  const [expandedRecord, setExpandedRecord] = useState<string | null>(null);
  const [loadingAudios, setLoadingAudios] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // 搜索筛选
  const [searchEmployee, setSearchEmployee] = useState('');
  const [searchDepartment, setSearchDepartment] = useState('');
  const [searchDate, setSearchDate] = useState('');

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
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    const filtered = records.filter((record) => {
      const matchEmployee = !searchEmployee || 
        record.employee_name.toLowerCase().includes(searchEmployee.toLowerCase());
      const matchDepartment = !searchDepartment || 
        record.department.toLowerCase().includes(searchDepartment.toLowerCase());
      const matchDate = !searchDate || record.interview_date === searchDate;
      return matchEmployee && matchDepartment && matchDate;
    });
    setFilteredRecords(filtered);
  }, [records, searchEmployee, searchDepartment, searchDate]);

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这条访谈记录吗？')) return;

    const res = await interviewApi.delete(id);
    if (res.success) {
      await loadRecords();
      setSelectedRecord(null);
      setExpandedRecord(null);
    } else {
      alert('删除失败: ' + res.error);
    }
  };

  const handlePreview = (record: InterviewRecord, type: 'summary' | 'score') => {
    setSelectedRecord(record);
    setPreviewType(type);
    setIsEditing(false);
    setEditContent('');
    setShowPreview(true);
  };

  // 进入编辑模式
  const handleStartEdit = () => {
    if (!selectedRecord) return;
    const content = previewType === 'summary'
      ? (selectedRecord.summary_md || '')
      : (selectedRecord.score_table_md || '');
    setEditContent(content);
    setIsEditing(true);
  };

  // 直接打开编辑模式（从列表按钮）
  const handleEdit = (record: InterviewRecord, type: 'summary' | 'score') => {
    setSelectedRecord(record);
    setPreviewType(type);
    const content = type === 'summary'
      ? (record.summary_md || '')
      : (record.score_table_md || '');
    setEditContent(content);
    setIsEditing(true);
    setShowPreview(true);
  };

  // 取消编辑
  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditContent('');
  };

  // 保存编辑内容
  const handleSaveEdit = async () => {
    if (!selectedRecord) return;
    setIsSaving(true);
    try {
      const updateData = previewType === 'summary'
        ? { summaryMd: editContent }
        : { scoreTableMd: editContent };
      const res = await interviewApi.update(selectedRecord.id, updateData);
      if (res.success && res.data) {
        // 更新本地记录数据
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
    } else {
      alert('该文件尚未生成，请先完成访谈并生成纪要');
    }
  };

  // 展开/折叠录音列表
  const handleToggleAudios = async (recordId: string) => {
    if (expandedRecord === recordId) {
      setExpandedRecord(null);
      return;
    }
    setExpandedRecord(recordId);

    // 如果还没加载过录音，则加载
    if (!recordAudios[recordId]) {
      setLoadingAudios(recordId);
      try {
        const res = await audioApi.listByRecord(recordId);
        if (res.success && res.data) {
          setRecordAudios(prev => ({ ...prev, [recordId]: res.data! }));
        } else {
          setRecordAudios(prev => ({ ...prev, [recordId]: [] }));
        }
      } catch {
        setRecordAudios(prev => ({ ...prev, [recordId]: [] }));
      } finally {
        setLoadingAudios(null);
      }
    }
  };

  // 播放/暂停录音
  const handlePlayAudio = (audioId: string, publicUrl: string) => {
    if (playingAudioId === audioId) {
      setPlayingAudioId(null);
      const audioEl = document.getElementById(`audio-player-${audioId}`) as HTMLAudioElement;
      if (audioEl) audioEl.pause();
      return;
    }
    // 先暂停其他正在播放的
    document.querySelectorAll('audio').forEach(el => {
      el.pause();
      el.currentTime = 0;
    });
    setPlayingAudioId(audioId);
    const audioEl = document.getElementById(`audio-player-${audioId}`) as HTMLAudioElement;
    if (audioEl) {
      audioEl.play().catch(() => {});
      audioEl.onended = () => setPlayingAudioId(null);
    }
  };

  // 下载录音文件
  const handleDownloadAudio = async (audio: InterviewAudio) => {
    if (!audio.publicUrl) return;
    handleDownloadAudioByUrl(audio.publicUrl, audio.file_name || '录音.webm');
  };

  // 通过 URL 下载录音文件
  const handleDownloadAudioByUrl = async (url: string, fileName: string) => {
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

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>访谈记录管理</h1>
        <div className="header-controls">
          <Link href="/" className="btn btn-secondary">
            返回主页面
          </Link>
        </div>
      </header>

      <div className="records-main-content">
        <div className="records-container">
          <div className="records-header">
            <h1>访谈记录管理</h1>
          </div>
          
          {/* 搜索筛选 */}
          <div className="records-filters">
            <div className="filter-group">
              <label>员工姓名</label>
              <input
                type="text"
                value={searchEmployee}
                onChange={(e) => setSearchEmployee(e.target.value)}
                placeholder="搜索员工姓名"
              />
            </div>
            <div className="filter-group">
              <label>部门</label>
              <input
                type="text"
                value={searchDepartment}
                onChange={(e) => setSearchDepartment(e.target.value)}
                placeholder="搜索部门"
              />
            </div>
            <div className="filter-group">
              <label>访谈日期</label>
              <input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
              />
            </div>
          </div>

          <div className="records-list">
            {isLoading ? (
              <div className="loading-state">加载中...</div>
            ) : filteredRecords.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📋</div>
                <div className="empty-text">暂无访谈记录</div>
              </div>
            ) : (
              filteredRecords.map((record) => (
                <div key={record.id} className="record-item">
                  <div className="record-info">
                    <div className="record-name">{record.employee_name}</div>
                    <div className="record-details">
                      {record.department} - {record.position}
                    </div>
                    <div className="record-date">
                      访谈日期: {record.interview_date}
                    </div>
                    <div className="record-status">
                      <span className={`status-badge ${record.status === 'completed' ? 'status-completed' : 'status-progress'}`}>
                        {record.status === 'completed' ? '已完成' : '进行中'}
                      </span>
                    </div>
                  </div>
                  <div className="record-actions">
                    <button
                      className="btn btn-success btn-small"
                      onClick={() => handlePreview(record, 'summary')}
                      disabled={!record.summary_md}
                      title={!record.summary_md ? '纪要尚未生成' : '查看访谈纪要'}
                    >
                      查看纪要
                    </button>
                    <button
                      className="btn btn-primary btn-small"
                      onClick={() => handleEdit(record, 'summary')}
                      disabled={!record.summary_md}
                      title={!record.summary_md ? '纪要尚未生成' : '编辑访谈纪要'}
                    >
                      编辑纪要
                    </button>
                    <button
                      className="btn btn-success btn-small"
                      onClick={() => handleDownload(record, 'summary')}
                      disabled={!record.summary_md}
                      title={!record.summary_md ? '纪要尚未生成' : '下载访谈纪要'}
                    >
                      下载纪要
                    </button>
                    <button
                      className="btn btn-primary btn-small"
                      onClick={() => handlePreview(record, 'score')}
                      disabled={!record.score_table_md}
                      title={!record.score_table_md ? '打分表尚未生成' : '查看能力打分表'}
                    >
                      查看打分表
                    </button>
                    <button
                      className="btn btn-primary btn-small"
                      onClick={() => handleEdit(record, 'score')}
                      disabled={!record.score_table_md}
                      title={!record.score_table_md ? '打分表尚未生成' : '编辑能力打分表'}
                    >
                      编辑打分表
                    </button>
                    <button
                      className="btn btn-primary btn-small"
                      onClick={() => handleDownload(record, 'score')}
                      disabled={!record.score_table_md}
                      title={!record.score_table_md ? '打分表尚未生成' : '下载能力打分表'}
                    >
                      下载打分表
                    </button>
                    <button
                      className={`btn btn-audio btn-small ${expandedRecord === record.id ? 'active' : ''}`}
                      onClick={() => handleToggleAudios(record.id)}
                    >
                      {expandedRecord === record.id ? '收起录音' : '录音'}
                    </button>
                    <button 
                      className="btn btn-danger btn-small"
                      onClick={() => handleDelete(record.id)}
                    >
                      删除
                    </button>
                  </div>

                  {/* 录音列表展开区域 */}
                  {expandedRecord === record.id && (
                    <div className="audios-panel">
                      {loadingAudios === record.id ? (
                        <div className="audios-loading">加载录音中...</div>
                      ) : (
                        <div className="audios-list">
                          {/* 完整录音 */}
                          {record.audio_zip_path && record.audio_public_url && (
                            <div className="audio-item audio-item-full">
                              <div className="audio-info">
                                <span className="audio-icon">
                                  {playingAudioId === 'full' ? '⏸' : '▶'}
                                </span>
                                <span className="audio-name">完整访谈录音</span>
                              </div>
                              <div className="audio-actions">
                                <button
                                  className="btn btn-small btn-play"
                                  onClick={() => handlePlayAudio('full', record.audio_public_url!)}
                                >
                                  {playingAudioId === 'full' ? '暂停' : '播放'}
                                </button>
                                <button
                                  className="btn btn-small btn-download-audio"
                                  onClick={() => handleDownloadAudioByUrl(record.audio_public_url!, `${record.employee_name}_${record.interview_date}_完整录音.webm`)}
                                >
                                  下载
                                </button>
                              </div>
                              <audio id="audio-player-full" src={record.audio_public_url} preload="metadata" />
                            </div>
                          )}
                          {/* 逐题录音 */}
                          {(recordAudios[record.id] || []).map((audio) => (
                            <div key={audio.id} className="audio-item">
                              <div className="audio-info">
                                <span className="audio-icon">
                                  {playingAudioId === audio.id ? '⏸' : '▶'}
                                </span>
                                <span className="audio-name">
                                  {audio.interview_questions?.title || audio.file_name}
                                </span>
                                <span className="audio-time">
                                  {new Date(audio.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <div className="audio-actions">
                                <button
                                  className="btn btn-small btn-play"
                                  onClick={() => handlePlayAudio(audio.id, audio.publicUrl!)}
                                >
                                  {playingAudioId === audio.id ? '暂停' : '播放'}
                                </button>
                                <button
                                  className="btn btn-small btn-download-audio"
                                  onClick={() => handleDownloadAudio(audio)}
                                >
                                  下载
                                </button>
                              </div>
                              {audio.publicUrl && (
                                <audio id={`audio-player-${audio.id}`} src={audio.publicUrl} preload="metadata" />
                              )}
                            </div>
                          ))}
                          {!record.audio_zip_path && (recordAudios[record.id] || []).length === 0 && (
                            <div className="audios-empty">暂无录音文件</div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 预览/编辑弹窗 - 支持Markdown渲染和在线编辑 */}
      {showPreview && selectedRecord && (
        <div className="modal" onClick={() => { if (!isEditing) setShowPreview(false); }}>
          <div className="modal-content preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="preview-modal-header">
              <h2>{previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}</h2>
              {!isEditing && (
                <button
                  className="btn btn-primary btn-small"
                  onClick={handleStartEdit}
                >
                  编辑
                </button>
              )}
            </div>
            {isEditing ? (
              <div className="edit-container">
                <textarea
                  className="edit-textarea"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="请输入内容..."
                />
              </div>
            ) : (
              <div className="preview-content">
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
            <div className="modal-buttons">
              {isEditing ? (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={handleCancelEdit}
                    disabled={isSaving}
                  >
                    取消
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleSaveEdit}
                    disabled={isSaving}
                  >
                    {isSaving ? '保存中...' : '保存'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={() => setShowPreview(false)}
                  >
                    关闭
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleDownload(selectedRecord, previewType)}
                  >
                    下载
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
