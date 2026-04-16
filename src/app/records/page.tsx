'use client';

import { useState, useEffect, useCallback } from 'react';
import { interviewApi, downloadFile, formatDateTime } from '@/lib/api';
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
    <div>
      <h1 className="text-2xl font-bold mb-6">访谈记录管理</h1>

      {/* 搜索筛选 */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">员工姓名</label>
            <input
              type="text"
              value={searchEmployee}
              onChange={(e) => setSearchEmployee(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="搜索员工姓名"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">部门</label>
            <input
              type="text"
              value={searchDepartment}
              onChange={(e) => setSearchDepartment(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
              placeholder="搜索部门"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">访谈日期</label>
            <input
              type="date"
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => {
                setSearchEmployee('');
                setSearchDepartment('');
                setSearchDate('');
              }}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
            >
              重置筛选
            </button>
          </div>
        </div>
      </div>

      {/* 记录列表 */}
      <div className="bg-white rounded-lg shadow">
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">加载中...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            {records.length === 0 ? '暂无访谈记录' : '未找到匹配的记录'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    员工姓名
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    部门
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    职位
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    访谈日期
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    创建时间
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRecords.map((record) => (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="font-medium text-gray-900">{record.employee_name}</div>
                      {record.interviewer && (
                        <div className="text-xs text-gray-500">访谈人: {record.interviewer}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {record.department}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {record.position}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                      {record.interview_date}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs rounded-full ${
                          record.status === 'completed'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {record.status === 'completed' ? '已完成' : '进行中'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(record.created_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      <div className="flex justify-end gap-2">
                        {record.status === 'completed' && (
                          <>
                            <button
                              onClick={() => handlePreview(record, 'summary')}
                              className="text-blue-600 hover:text-blue-800"
                            >
                              预览纪要
                            </button>
                            <button
                              onClick={() => handlePreview(record, 'score')}
                              className="text-green-600 hover:text-green-800"
                            >
                              预览评分
                            </button>
                            <button
                              onClick={() => handleDownload(record, 'summary')}
                              className="text-purple-600 hover:text-purple-800"
                            >
                              下载纪要
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(record.id)}
                          className="text-red-600 hover:text-red-800"
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 预览弹窗 */}
      {showPreview && selectedRecord && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">
                {previewType === 'summary' ? '访谈纪要' : '能力评估打分表'}
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDownload(selectedRecord, previewType)}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  下载文件
                </button>
                <button
                  onClick={() => setShowPreview(false)}
                  className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
                >
                  关闭
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6">
              <pre className="whitespace-pre-wrap text-sm font-mono">
                {previewType === 'summary'
                  ? selectedRecord.summary_md || '暂无访谈纪要'
                  : selectedRecord.score_table_md || '暂无能力评估'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
