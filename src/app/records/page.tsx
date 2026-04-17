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

  // 编辑模式
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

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

  useEffect(() => { loadRecords(); }, [loadRecords]);

  useEffect(() => {
    const filtered = records.filter((record) => {
      const matchEmployee = !searchEmployee || record.employee_name.toLowerCase().includes(searchEmployee.toLowerCase());
      const matchDepartment = !searchDepartment || record.department.toLowerCase().includes(searchDepartment.toLowerCase());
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

  // 下载录音文件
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

  return (
    <div className="records-page">
      <header className="records-page-header">
        <div className="header-left">
          <Link href="/" className="back-link">← 返回</Link>
          <h1>访谈记录</h1>
        </div>
        <div className="header-filters">
          <input
            type="text"
            value={searchEmployee}
            onChange={(e) => setSearchEmployee(e.target.value)}
            placeholder="姓名"
            className="filter-input"
          />
          <input
            type="text"
            value={searchDepartment}
            onChange={(e) => setSearchDepartment(e.target.value)}
            placeholder="部门"
            className="filter-input"
          />
          <input
            type="date"
            value={searchDate}
            onChange={(e) => setSearchDate(e.target.value)}
            className="filter-input"
          />
        </div>
      </header>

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
                        <a
                          href={record.audio_public_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link-btn"
                        >
                          播放
                        </a>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => handleDownloadAudio(record.audio_public_url!, `${record.employee_name}_${record.interview_date}_完整录音.webm`)}
                        >
                          下载
                        </button>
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
            ) : (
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
