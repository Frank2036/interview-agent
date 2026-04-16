'use client';

import { useState, useEffect, useCallback } from 'react';
import { interviewApi, downloadFile } from '@/lib/api';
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
    const res = await interviewApi.list();
    if (res.success && res.data) {
      setRecords(res.data);
    }
    setIsLoading(false);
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
          <button 
            className="btn btn-secondary"
            onClick={() => window.location.href = '/'}
          >
            返回主页面
          </button>
        </div>
      </header>

      <div className="records-main-content">
        <div className="records-container">
          <div className="records-header">
            <h1>📚 访谈记录管理</h1>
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

      {/* 预览弹窗 */}
      {showPreview && selectedRecord && (
        <div className="modal" onClick={() => setShowPreview(false)}>
          <div className="modal-content preview-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}</h2>
            <div className="preview-content">
              <pre>
                {previewType === 'summary' ? selectedRecord.summary_md : selectedRecord.score_table_md}
              </pre>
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

      <style jsx>{`
        .records-main-content {
          flex: 1;
          overflow: hidden;
          padding: 12px;
          min-height: 0;
        }

        .records-container {
          max-width: 1200px;
          margin: 0 auto;
          background: white;
          border-radius: 16px;
          padding: 30px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.3);
          height: 100%;
          display: flex;
          flex-direction: column;
        }

        .records-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
          padding-bottom: 20px;
          border-bottom: 2px solid #f0f0f0;
        }

        .records-header h1 {
          margin: 0;
          color: #333;
          font-size: 1.3rem;
        }

        .records-filters {
          display: flex;
          gap: 15px;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }

        .filter-group {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .filter-group label {
          font-size: 0.78rem;
          color: #666;
          font-weight: 500;
        }

        .filter-group input {
          padding: 6px 10px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 0.82rem;
          min-width: 150px;
        }

        .records-list {
          display: flex;
          flex-direction: column;
          gap: 15px;
          flex: 1;
          overflow-y: auto;
        }

        .record-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 20px;
          background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
          border-radius: 12px;
          border-left: 5px solid #667eea;
        }

        .record-info {
          flex: 1;
        }

        .record-name {
          font-weight: 600;
          color: #333;
          font-size: 1rem;
          margin-bottom: 5px;
        }

        .record-details {
          color: #666;
          font-size: 0.85rem;
          margin-bottom: 3px;
        }

        .record-date {
          color: #888;
          font-size: 0.78rem;
        }

        .record-status {
          margin-top: 8px;
        }

        .status-badge {
          padding: 3px 10px;
          border-radius: 12px;
          font-size: 0.72rem;
          font-weight: 500;
        }

        .status-completed {
          background: #d4edda;
          color: #155724;
        }

        .status-progress {
          background: #fff3cd;
          color: #856404;
        }

        .record-actions {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .empty-state {
          text-align: center;
          padding: 60px 20px;
          color: #888;
        }

        .empty-icon {
          font-size: 64px;
          margin-bottom: 15px;
        }

        .empty-text {
          font-size: 1rem;
        }

        .loading-state {
          text-align: center;
          padding: 60px 20px;
          color: #888;
        }

        .preview-modal {
          max-width: 800px;
          width: 90%;
          max-height: 80vh;
          display: flex;
          flex-direction: column;
        }

        .preview-content {
          flex: 1;
          overflow-y: auto;
          background: #f8f9fa;
          padding: 15px;
          border-radius: 8px;
          margin: 15px 0;
        }

        .preview-content pre {
          white-space: pre-wrap;
          word-wrap: break-word;
          font-family: inherit;
          font-size: 0.85rem;
          line-height: 1.6;
        }

        .modal-buttons {
          display: flex;
          gap: 8px;
          justify-content: flex-end;
        }
      `}</style>
    </div>
  );
}
