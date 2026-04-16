'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { interviewApi, downloadFile } from '@/lib/api';
import { renderMarkdownToHtml } from '@/lib/markdown';
import type { InterviewRecord } from '@/lib/types';

export default function RecordsPage() {
  const [records, setRecords] = useState<InterviewRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<InterviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState<InterviewRecord | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewType, setPreviewType] = useState<'summary' | 'score'>('summary');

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
    } else {
      alert('删除失败: ' + res.error);
    }
  };

  const handlePreview = (record: InterviewRecord, type: 'summary' | 'score') => {
    setSelectedRecord(record);
    setPreviewType(type);
    setShowPreview(true);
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
                    {record.summary_md && (
                      <>
                        <button 
                          className="btn btn-success btn-small"
                          onClick={() => handlePreview(record, 'summary')}
                        >
                          查看纪要
                        </button>
                        <button 
                          className="btn btn-success btn-small"
                          onClick={() => handleDownload(record, 'summary')}
                        >
                          下载纪要
                        </button>
                      </>
                    )}
                    {record.score_table_md && (
                      <>
                        <button 
                          className="btn btn-primary btn-small"
                          onClick={() => handlePreview(record, 'score')}
                        >
                          查看打分表
                        </button>
                        <button 
                          className="btn btn-primary btn-small"
                          onClick={() => handleDownload(record, 'score')}
                        >
                          下载打分表
                        </button>
                      </>
                    )}
                    <button 
                      className="btn btn-danger btn-small"
                      onClick={() => handleDelete(record.id)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 预览弹窗 - 支持Markdown渲染 */}
      {showPreview && selectedRecord && (
        <div className="modal" onClick={() => setShowPreview(false)}>
          <div className="modal-content preview-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}</h2>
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
            <div className="modal-buttons">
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
