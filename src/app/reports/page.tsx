'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { request } from '@/lib/api';
import { AUTH_TOKEN_KEY } from '@/lib/auth';
import { useAuth } from '@/hooks/use-auth';
import ReactECharts from 'echarts-for-react';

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

interface OverviewData {
  totalCapabilities: number;
  totalInterviewed: number;
  supplierCount: number;
  expertCount: number;
  companyScore: number;
  gapCount: number;
  uncoveredCount: number;
}

interface CategoryItem {
  id: string;
  title: string;
  question_order: number;
  companyScore: number;
  expertScore: number;
  vendorScore: number;
  ratingCount: number;
  distribution: Record<number, number>;
  employees: Array<{ name: string; department: string; score: number }>;
  vendors: Array<{ company_name: string; score: number }>;
}

interface CategoryGroup {
  majorCategory: string;
  name: string;
  order: number;
  items: Array<CategoryItem>;
}

interface DashboardResponse {
  overview: OverviewData;
  categories: CategoryGroup[];
  gapTop5: Array<{ name: string; score: number; major: string }>;
  questionScores: Record<string, CategoryItem>;
}

const REPORT_TYPES = [
  {
    type: 'employee_capability',
    title: '员工能力清单总表',
    desc: '所有已调研员工在38项能力上的评分汇总，含员工基本信息',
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
  const { authenticated, role } = useAuth();
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [analysisContent, setAnalysisContent] = useState('');
  const [analysisStatus, setAnalysisStatus] = useState('');
  const [analysisDone, setAnalysisDone] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [dashData, setDashData] = useState<DashboardResponse | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const loadReports = useCallback(async () => {
    try {
      const res = await request<ReportRecord[]>('/reports');
      if (res.success && res.data) setReports(res.data);
    } catch (err) {
      console.error('加载报告列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      const res = await request<DashboardResponse>('/dashboard');
      if (res.success && res.data) setDashData(res.data);
    } catch (err) {
      console.error('加载仪表盘数据失败:', err);
    }
  }, []);

  useEffect(() => { loadReports(); loadDashboardData(); }, [loadReports, loadDashboardData]);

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

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?(.+?)"?$/);
      a.download = match ? decodeURIComponent(match[1]) : `${reportType}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      await loadReports();
    } catch (err) {
      console.error('生成报告失败:', err);
      alert('生成报告失败');
    } finally {
      setGenerating(null);
    }
  };

  // 生成 R4 分析报告（SSE流式）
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
              setAnalysisStatus('AI分析完成');
            } else if (obj.type === 'error') {
              alert(`生成失败: ${obj.error}`);
              setGenerating(null);
              return;
            }
          } catch { /* ignore parse errors */ }
        }
      }

      // 保存分析报告到后端（生成Excel+记录）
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

      setGenerating(null);
    } catch (err) {
      console.error('生成分析报告失败:', err);
      alert('生成分析报告失败');
      setGenerating(null);
    }
  };

  // 下载 PDF（前端 html2canvas + jspdf）
  const downloadPdf = async () => {
    if (!reportRef.current) return;
    setDownloadingPdf(true);
    try {
      const html2canvas = (await import('html2canvas-pro')).default;
      const { jsPDF } = await import('jspdf');

      const el = reportRef.current;
      // 临时设置白色背景确保截图质量
      const origBg = el.style.background;
      el.style.background = '#ffffff';

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
      });

      el.style.background = origBg;

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const imgWidth = canvas.width;
      const imgHeight = canvas.height;

      // A4: 210 x 297 mm
      const pdfWidth = 210;
      const pdfHeight = 297;
      const margin = 10;
      const contentWidth = pdfWidth - margin * 2;
      const scaleFactor = contentWidth / imgWidth;
      const contentHeight = imgHeight * scaleFactor;

      const pdf = new jsPDF('p', 'mm', 'a4');

      // 如果内容超过一页，分页处理
      let position = 0;
      const pageContentHeight = pdfHeight - margin * 2;
      let remainingHeight = contentHeight;

      while (remainingHeight > 0) {
        if (position > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', margin, margin - position * scaleFactor / (contentHeight / imgHeight) + margin, contentWidth, contentHeight);

        // 更精确的分页：裁剪canvas
        remainingHeight -= pageContentHeight;
        position += pageContentHeight;
      }

      // 简单方式：一页一页添加
      // 重新生成：按页切分
      const pdf2 = new jsPDF('p', 'mm', 'a4');
      const totalPages = Math.ceil(contentHeight / pageContentHeight);

      for (let i = 0; i < totalPages; i++) {
        if (i > 0) pdf2.addPage();
        // 每页放置对应位置的内容
        pdf2.addImage(imgData, 'JPEG', margin, margin - i * pageContentHeight, contentWidth, contentHeight);
      }

      pdf2.save(`公司技术能力分析报告_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF生成失败:', err);
      alert('PDF生成失败，请重试');
    } finally {
      setDownloadingPdf(false);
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
      a.download = match ? decodeURIComponent(match[1]) : `${report.title}.${report.file_format}`;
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
      await request(`/reports/${id}`, { method: 'DELETE' });
      await loadReports();
    } catch {
      alert('删除失败');
    } finally {
      setDeleting(null);
    }
  };

  function getAuthHeaders(): Record<string, string> {
    const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : '';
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

  // === ECharts 配置 ===
  // 从 categories 扁平结构中按 majorCategory 分组
  const getMajorGroups = () => {
    if (!dashData?.categories) return [];
    const groups: Record<string, { total: number; count: number }> = {};
    for (const cat of dashData.categories) {
      const major = cat.majorCategory || cat.name;
      if (!groups[major]) groups[major] = { total: 0, count: 0 };
      for (const item of (cat.items || [])) {
        const score = dashData.questionScores?.[item.id]?.companyScore;
        if (score) { groups[major].total += score; groups[major].count += 1; }
      }
    }
    return Object.entries(groups).map(([name, s]) => ({ name, avgScore: s.count > 0 ? Math.round((s.total / s.count) * 100) / 100 : 0 }));
  };

  // 从 categories 扁平结构中按子类分组
  const getSubGroups = () => {
    if (!dashData?.categories) return [];
    const subs: { name: string; avgScore: number; major: string }[] = [];
    for (const cat of dashData.categories) {
      const major = cat.majorCategory || cat.name;
      let total = 0, count = 0;
      for (const item of (cat.items || [])) {
        const score = dashData.questionScores?.[item.id]?.companyScore;
        if (score) { total += score; count += 1; }
      }
      subs.push({ name: cat.name, avgScore: count > 0 ? Math.round((total / count) * 100) / 100 : 0, major });
    }
    return subs;
  };

  // 大类能力雷达图
  const getRadarOption = () => {
    const majorData = getMajorGroups();
    if (majorData.length === 0) return {};
    return {
      tooltip: { trigger: 'item' },
      radar: {
        indicator: majorData.map(d => ({ name: d.name, max: 5 })),
        radius: '65%',
        axisName: { color: '#475569', fontSize: 11 },
        splitArea: { areaStyle: { color: ['#fff', '#F8FAFC'] } },
      },
      series: [{
        type: 'radar',
        data: [{
          value: majorData.map(d => d.avgScore),
          name: '能力评分',
          areaStyle: { color: 'rgba(79, 70, 229, 0.15)' },
          lineStyle: { color: '#4F46E5', width: 2 },
          itemStyle: { color: '#4F46E5' },
        }],
      }],
    };
  };

  // 子类能力柱状图
  const getBarOption = () => {
    const subData = getSubGroups();
    if (subData.length === 0) return {};
    subData.sort((a, b) => a.avgScore - b.avgScore);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 100, right: 30, top: 10, bottom: 30 },
      xAxis: { type: 'value', max: 5, splitNumber: 5, axisLabel: { fontSize: 11 } },
      yAxis: { type: 'category', data: subData.map(d => d.name), axisLabel: { fontSize: 11 } },
      series: [{
        type: 'bar',
        data: subData.map(d => ({
          value: d.avgScore,
          itemStyle: {
            color: d.major === '规划设计咨询' ? '#4F46E5' : d.major === '运营运维服务' ? '#059669' : '#D97706',
          },
        })),
        barWidth: 14,
        label: { show: true, position: 'right', fontSize: 11, formatter: '{c}' },
      }],
    };
  };

  // 缺口能力柱状图：子类均分 ≤ 2
  const getGapOption = () => {
    const subData = getSubGroups().filter(d => d.avgScore > 0 && d.avgScore <= 2);
    if (subData.length === 0) return {};
    subData.sort((a, b) => a.avgScore - b.avgScore);
    const data = subData.slice(0, 10);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 100, right: 30, top: 10, bottom: 30 },
      xAxis: { type: 'value', max: 5, axisLabel: { fontSize: 11 } },
      yAxis: { type: 'category', data: data.map(d => d.name), axisLabel: { fontSize: 11 } },
      series: [{
        type: 'bar',
        data: data.map(d => ({
          value: d.avgScore,
          itemStyle: { color: d.avgScore <= 1 ? '#EF4444' : '#F97316' },
        })),
        barWidth: 14,
        label: { show: true, position: 'right', fontSize: 11, formatter: '{c}' },
      }],
    };
  };

  // 重点员工分析
  const getTopEmployeeOption = () => {
    if (!dashData?.questionScores) return {};
    const qs = dashData.questionScores;
    const employeeScores: Record<string, { total: number; count: number; highCount: number }> = {};
    for (const qId of Object.keys(qs)) {
      const q = qs[qId];
      if (q.employees) {
        for (const emp of q.employees) {
          if (!employeeScores[emp.name]) employeeScores[emp.name] = { total: 0, count: 0, highCount: 0 };
          employeeScores[emp.name].total += emp.score || 0;
          employeeScores[emp.name].count += 1;
          if ((emp.score || 0) >= 3) employeeScores[emp.name].highCount += 1;
        }
      }
    }
    const data = Object.entries(employeeScores)
      .map(([name, s]) => ({ name, avgScore: s.count > 0 ? Math.round((s.total / s.count) * 100) / 100 : 0, highCount: s.highCount }))
      .sort((a, b) => b.avgScore - a.avgScore)
      .slice(0, 8);
    if (data.length === 0) return {};
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: ['平均评分', '高分能力项'], top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 80, right: 30, top: 35, bottom: 20 },
      xAxis: { type: 'category', data: data.map(d => d.name), axisLabel: { fontSize: 11, rotate: 20 } },
      yAxis: [
        { type: 'value', max: 5, name: '评分', axisLabel: { fontSize: 10 } },
        { type: 'value', name: '项数', axisLabel: { fontSize: 10 } },
      ],
      series: [
        {
          name: '平均评分', type: 'bar', data: data.map(d => d.avgScore),
          itemStyle: { color: '#4F46E5' }, barWidth: 18,
          label: { show: true, position: 'top', fontSize: 10, formatter: '{c}' },
        },
        {
          name: '高分能力项', type: 'line', yAxisIndex: 1,
          data: data.map(d => d.highCount),
          itemStyle: { color: '#059669' }, lineStyle: { width: 2 },
          symbol: 'circle', symbolSize: 6,
        },
      ],
    };
  };

  // === Markdown 渲染 ===
  const renderMarkdown = (text: string) => {
    let html = text
      .replace(/^### (.+)$/gm, '<h3 style="font-size:15px;font-weight:700;color:#1E293B;margin:16px 0 8px">$1</h3>')
      .replace(/^## (.+)$/gm, '<h2 style="font-size:17px;font-weight:700;color:#0F172A;margin:20px 0 10px;border-bottom:1px solid #E2E8F0;padding-bottom:6px">$1</h2>')
      .replace(/^# (.+)$/gm, '<h1 style="font-size:20px;font-weight:700;color:#0F172A;margin:24px 0 12px">$1</h1>')
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#1E293B">$1</strong>')
      .replace(/^- (.+)$/gm, '<div style="padding-left:16px;margin:4px 0;position:relative"><span style="position:absolute;left:4px;top:0;color:#94A3B8">•</span>$1</div>')
      .replace(/^\d+\. (.+)$/gm, '<div style="padding-left:20px;margin:4px 0">$1</div>')
      .replace(/\n{2,}/g, '<div style="height:8px"></div>')
      .replace(/\n/g, '<br/>');
    return html;
  };

  if (!authenticated) return null;

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
      {/* 标题 */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1E293B', margin: 0 }}>报告生成</h1>
        <p style={{ fontSize: 14, color: '#64748B', marginTop: 8 }}>生成和下载各类能力评估报告</p>
      </div>

      {/* 报告类型卡片 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16, marginBottom: 32 }}>
        {REPORT_TYPES.filter(rt => {
          // manager 和 viewer 只能看到供应商和专家报告
          if (role === 'manager' || role === 'viewer') {
            return rt.type === 'vendor_capability' || rt.type === 'expert_capability';
          }
          return true;
        }).map((rt) => {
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

      {/* R4 分析报告在线展示 */}
      {(generating === 'company_analysis' || analysisDone) && role === 'admin' && (
        <div ref={reportRef} style={{
          background: '#fff', borderRadius: 12, padding: 24, marginBottom: 24,
          border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
        }}>
          {/* 报告头 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottom: '2px solid #4F46E5', paddingBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: '#1E293B', margin: 0 }}>公司技术能力分析报告</h2>
              <div style={{ fontSize: 13, color: '#64748B', marginTop: 6 }}>
                生成时间：{new Date().toLocaleString('zh-CN')} | 数据截止：{new Date().toISOString().slice(0, 10)}
              </div>
            </div>
            {analysisDone && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={downloadPdf}
                  disabled={downloadingPdf}
                  style={{
                    padding: '8px 16px', borderRadius: 8, border: '1px solid #DC2626',
                    background: downloadingPdf ? '#FEE2E2' : '#fff', color: '#DC2626',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                  }}
                >
                  {downloadingPdf ? '生成中...' : 'PDF下载'}
                </button>
              </div>
            )}
          </div>

          {/* 关键指标 */}
          {dashData && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
              {[
                { label: '组织均分', value: dashData.overview?.companyScore?.toFixed(2) || '-', color: '#4F46E5', sub: `满分5.0` },
                { label: '能力覆盖', value: `${(dashData.overview?.totalCapabilities || 0) - (dashData.overview?.uncoveredCount || 0)}/${dashData.overview?.totalCapabilities || 40}`, color: '#059669', sub: '已评估/总项' },
                { label: '能力缺口', value: `${dashData.overview?.gapCount || 0}`, color: '#DC2626', sub: '评分≤2' },
                { label: '已调研员工', value: `${dashData.overview?.totalInterviewed || 0}`, color: '#D97706', sub: `供应商${dashData.overview?.supplierCount || 0}` },
              ].map((m) => (
                <div key={m.label} style={{
                  background: `${m.color}08`, borderRadius: 10, padding: '14px 16px',
                  border: `1px solid ${m.color}20`,
                }}>
                  <div style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>{m.label}</div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: m.color }}>{m.value}</div>
                  <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>{m.sub}</div>
                </div>
              ))}
            </div>
          )}

          {/* 图表区域 */}
          {dashData && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
              {/* 雷达图：大类能力 */}
              <div style={{ background: '#FAFBFC', borderRadius: 10, padding: 16, border: '1px solid #F1F5F9' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 8 }}>大类能力雷达图</div>
                <ReactECharts option={getRadarOption()} style={{ height: 260 }} />
              </div>
              {/* 柱状图：子类评分 */}
              <div style={{ background: '#FAFBFC', borderRadius: 10, padding: 16, border: '1px solid #F1F5F9' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 8 }}>子类能力评分</div>
                <ReactECharts option={getBarOption()} style={{ height: 260 }} />
              </div>
              {/* 缺口分析 */}
              <div style={{ background: '#FAFBFC', borderRadius: 10, padding: 16, border: '1px solid #F1F5F9' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 8 }}>能力缺口（评分≤2）</div>
                <ReactECharts option={getGapOption()} style={{ height: 260 }} />
              </div>
              {/* 重点员工 */}
              <div style={{ background: '#FAFBFC', borderRadius: 10, padding: 16, border: '1px solid #F1F5F9' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginBottom: 8 }}>重点员工分析</div>
                <ReactECharts option={getTopEmployeeOption()} style={{ height: 260 }} />
              </div>
            </div>
          )}

          {/* AI 分析内容 */}
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#1E293B', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 4, height: 18, background: '#4F46E5', borderRadius: 2, display: 'inline-block' }} />
              AI 分析与建议
              {generating === 'company_analysis' && !analysisDone && (
                <span style={{ fontSize: 12, color: '#94A3B8', fontWeight: 400 }}>{analysisStatus}</span>
              )}
            </div>
            {analysisContent ? (
              <div
                style={{
                  background: '#F8FAFC', borderRadius: 8, padding: 20,
                  fontSize: 13, lineHeight: 1.9, color: '#334155',
                }}
                dangerouslySetInnerHTML={{ __html: renderMarkdown(analysisContent) }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 32, color: '#94A3B8' }}>
                <span style={{ animation: 'pulse 1.5s infinite' }}>●</span> AI正在分析中，请稍候...
              </div>
            )}
          </div>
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
              {reports.filter(r => {
                // manager 和 viewer 只能看到供应商和专家报告
                if (role === 'manager' || role === 'viewer') {
                  return r.report_type === 'vendor_capability' || r.report_type === 'expert_capability';
                }
                return true;
              }).map((r) => {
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
