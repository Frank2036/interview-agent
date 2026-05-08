'use client';

import { useState, useEffect, useCallback } from 'react';
import { request } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';

// === 类型 ===
interface ReportRecord {
  id: string;
  report_type: string;
  title: string;
  file_path: string | null;
  file_format: string;
  file_size: number;
  summary: string | null;
  status: string;
  created_at: string;
}

const REPORT_TYPES = [
  {
    type: 'employee_capability',
    title: '员工能力清单总表',
    desc: '所有已调研员工在40项能力上的评分汇总，含员工基本信息',
    icon: '👤',
    color: '#4F46E5',
  },
  {
    type: 'vendor_capability',
    title: '供应商能力清单总表',
    desc: '所有供应商在各项能力上的评分汇总，含供应商基本信息',
    icon: '🏢',
    color: '#059669',
  },
  {
    type: 'expert_capability',
    title: '专家能力清单总表',
    desc: '所有外部专家在各项能力上的评分汇总，含专家联系方式',
    icon: '🎓',
    color: '#D97706',
  },
  {
    type: 'company_analysis',
    title: '公司技术能力分析报告',
    desc: '包含公司能力总览、各项能力分析、重点员工/供应商分析、AI提升建议',
    icon: '📊',
    color: '#DC2626',
  },
];

export default function ReportsPage() {
  const { authenticated } = useAuth();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [analysisContent, setAnalysisContent] = useState('');
  const [analysisStatus, setAnalysisStatus] = useState('');
  const [analysisDone, setAnalysisDone] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    try {
      const res = await request<ReportRecord[]>('/api/reports');
      if (res.success && res.data) setReports(res.data);
    } catch (err) {
      console.error('加载报告列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadReports(); }, [loadReports]);

  // 生成 R1-R3 Excel 报告
  const generateExcel = async (reportType: string) => {
    setGenerating(reportType);
    try {
      const res = await fetch('/api/reports/generate-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ report_type: reportType }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '生成失败' }));
        alert(err.error || '生成报告失败');
        return;
      }

      // 下载文件
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?(.+?)"?$/);
      a.download = match ? decodeURIComponent(match[1]) : `${reportType}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);

      // 刷新列表
      await loadReports();
    } catch (err) {
      console.error('生成报告失败:', err);
      alert('生成报告失败');
    } finally {
      setGenerating(null);
    }
  };

  // 生成 R4 分析报告（SSE流式 → 完成后生成Excel）
  const generateAnalysis = async () => {
    setGenerating('company_analysis');
    setAnalysisContent('');
    setAnalysisStatus('正在分析数据...');
    setAnalysisDone(false);

    try {
      const res = await fetch('/api/reports/generate-analysis-stream', {
        method: 'POST',
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '生成失败' }));
        alert(err.error || '生成分析失败');
        setGenerating(null);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) { setGenerating(null); return; }

      const decoder = new TextDecoder();
      let content = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const obj = JSON.parse(line.slice(6));
            if (obj.type === 'analysis_chunk') {
              content += obj.content;
              setAnalysisContent(content);
            } else if (obj.type === 'status') {
              setAnalysisStatus(obj.message as string);
            } else if (obj.type === 'done') {
              setAnalysisDone(true);
              setAnalysisStatus('AI分析完成，正在生成Excel报告...');
            } else if (obj.type === 'error') {
              alert(`生成失败: ${obj.error}`);
              setGenerating(null);
              return;
            }
          } catch { /* ignore parse errors */ }
        }
      }

      // 生成 Excel
      if (content) {
        const excelRes = await fetch('/api/reports/generate-analysis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ analysis_content: content }),
        });

        if (excelRes.ok) {
          const blob = await excelRes.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const disposition = excelRes.headers.get('Content-Disposition') || '';
          const match = disposition.match(/filename="?(.+?)"?$/);
          a.download = match ? decodeURIComponent(match[1]) : '公司技术能力分析报告.xlsx';
          a.click();
          window.URL.revokeObjectURL(url);
          await loadReports();
        }
      }

      setAnalysisStatus('报告生成完成');
      setGenerating(null);
    } catch (err) {
      console.error('生成分析报告失败:', err);
      alert('生成分析报告失败');
      setGenerating(null);
    }
  };

  // 下载历史报告
  const downloadReport = async (report: ReportRecord) => {
    try {
      const res = await fetch(`/api/reports/${report.id}/download`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) { alert('下载失败'); return; }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?(.+?)"?$/);
      a.download = match ? decodeURIComponent(match[1]) : `${report.title}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('下载失败');
    }
  };

  // 删除报告
  const deleteReport = async (id: string) => {
    if (!confirm('确定要删除此报告吗？')) return;
    setDeleting(id);
    try {
      await request(`/api/reports/${id}`, { method: 'DELETE' });
      await loadReports();
    } catch {
      alert('删除失败');
    } finally {
      setDeleting(null);
    }
  };

  function getAuthHeaders(): Record<string, string> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('interview_auth_token') : '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const typeMap: Record<string, typeof REPORT_TYPES[number]> = {};
  for (const t of REPORT_TYPES) typeMap[t.type] = t;

  if (!authenticated) return null;

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1200, margin: '0 auto' }}>
      {/* 标题 */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1E293B', margin: 0 }}>报告生成</h1>
        <p style={{ fontSize: 14, color: '#64748B', marginTop: 8 }}>生成和下载各类能力评估报告</p>
      </div>

      {/* 报告类型卡片 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16, marginBottom: 32 }}>
        {REPORT_TYPES.map((rt) => {
          const isGen = generating === rt.type;
          const isR4 = rt.type === 'company_analysis';
          return (
            <div key={rt.type} style={{
              background: '#fff', borderRadius: 12, padding: 20,
              border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: `${rt.color}12`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 22,
                }}>
                  {rt.icon}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: '#1E293B' }}>{rt.title}</div>
                  <div style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>{rt.desc}</div>
                </div>
              </div>
              <button
                onClick={() => isR4 ? generateAnalysis() : generateExcel(rt.type)}
                disabled={!!generating}
                style={{
                  padding: '8px 20px', borderRadius: 8, border: 'none', cursor: generating ? 'wait' : 'pointer',
                  background: isGen ? rt.color + '60' : rt.color, color: '#fff',
                  fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
                  transition: 'opacity 0.2s',
                }}
              >
                {isGen ? '生成中...' : '生成'}
              </button>
            </div>
          );
        })}
      </div>

      {/* R4 分析进度 */}
      {(generating === 'company_analysis' || analysisDone) && (
        <div style={{
          background: '#fff', borderRadius: 12, padding: 20, marginBottom: 24,
          border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
        }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#1E293B', marginBottom: 12 }}>
            {analysisStatus}
          </div>
          {analysisContent && (
            <div style={{
              background: '#F8FAFC', borderRadius: 8, padding: 16,
              maxHeight: 400, overflow: 'auto', fontSize: 13, lineHeight: 1.8,
              color: '#334155', whiteSpace: 'pre-wrap',
            }}>
              {analysisContent}
            </div>
          )}
          {generating === 'company_analysis' && !analysisContent && (
            <div style={{ textAlign: 'center', padding: 20, color: '#94A3B8' }}>
              <span style={{ animation: 'pulse 1.5s infinite' }}>●</span> AI正在分析中，请稍候...
            </div>
          )}
        </div>
      )}

      {/* 历史报告列表 */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20,
        border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
      }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: '#1E293B', marginBottom: 16 }}>
          历史报告
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 24, color: '#94A3B8' }}>加载中...</div>
        ) : reports.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24, color: '#94A3B8', fontSize: 14 }}>
            暂无历史报告，请先生成报告
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #E2E8F0' }}>
                <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748B', fontWeight: 600 }}>类型</th>
                <th style={{ padding: '10px 8px', textAlign: 'left', color: '#64748B', fontWeight: 600 }}>标题</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B', fontWeight: 600 }}>格式</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B', fontWeight: 600 }}>大小</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B', fontWeight: 600 }}>生成时间</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B', fontWeight: 600 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => {
                const rt = typeMap[r.report_type];
                return (
                  <tr key={r.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <span style={{ marginRight: 6 }}>{rt?.icon || '📄'}</span>
                      <span style={{ color: '#475569' }}>{rt?.title || r.report_type}</span>
                    </td>
                    <td style={{ padding: '10px 8px', color: '#1E293B', fontWeight: 500 }}>{r.title}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B' }}>{r.file_format?.toUpperCase()}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B' }}>{formatSize(r.file_size)}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'center', color: '#64748B' }}>{formatDate(r.created_at)}</td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      <button
                        onClick={() => downloadReport(r)}
                        disabled={!r.file_path}
                        style={{
                          padding: '4px 12px', borderRadius: 6, border: '1px solid #4F46E5',
                          background: 'transparent', color: '#4F46E5', fontSize: 12, cursor: r.file_path ? 'pointer' : 'not-allowed',
                          marginRight: 8, opacity: r.file_path ? 1 : 0.4,
                        }}
                      >
                        下载
                      </button>
                      <button
                        onClick={() => deleteReport(r.id)}
                        disabled={deleting === r.id}
                        style={{
                          padding: '4px 12px', borderRadius: 6, border: '1px solid #EF4444',
                          background: 'transparent', color: '#EF4444', fontSize: 12, cursor: 'pointer',
                          opacity: deleting === r.id ? 0.5 : 1,
                        }}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}
