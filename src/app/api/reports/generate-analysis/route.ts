import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAuthToken } from '@/lib/auth';
import ExcelJS from 'exceljs';

const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

const TECH_SERVICE_SUBS = ['基础设施', '技术能力-基础设施', '数据管理', '技术能力-数据管理',
  '人工智能', '技术能力-人工智能', '应用系统', '技术能力-应用系统',
  '行业方案', '技术能力-行业方案', '定制开发', '技术能力-定制开发'];

function getMajorCategory(cat: string): string {
  if (cat === '规划设计咨询') return '规划设计咨询';
  if (cat === '运营运维服务') return '运营运维服务';
  if (TECH_SERVICE_SUBS.includes(cat) || cat.startsWith('技术能力-')) return '技术服务';
  return cat;
}

function getSubName(cat: string): string {
  if (cat.startsWith('技术能力-')) return cat.replace('技术能力-', '');
  return cat;
}

async function authenticate(request: Request): Promise<string | null> {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token || !(await verifyAuthToken(token))) return null;
  return token;
}

export async function POST(request: Request) {
  const token = await authenticate(request);
  if (!token) {
    return NextResponse.json({ error: '未登录', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const { analysis_content } = await request.json();

    const supabase = getSupabaseClient();

    // === 获取能力项 ===
    const { data: questions } = await supabase
      .from('interview_questions')
      .select('id, category, title, question_order')
      .order('category')
      .order('question_order');

    const capQuestions = (questions || []).filter(
      (q: { category: string }) => !EXCLUDED_CATEGORIES.includes(q.category)
    );

    // 构建分类结构
    type QItem = { id: string; category: string; title: string; question_order: number };
    const subOrder = ['规划设计咨询', '基础设施', '数据管理', '人工智能', '应用系统', '行业方案', '定制开发', '运营运维服务'];
    const subMap = new Map<string, QItem[]>();
    for (const q of capQuestions) {
      const sub = getSubName(q.category);
      if (!subMap.has(sub)) subMap.set(sub, []);
      subMap.get(sub)!.push(q as QItem);
    }

    // === 获取员工评分 ===
    const { data: records } = await supabase
      .from('interview_records')
      .select('id, employee_name, answers, department, position')
      .eq('status', 'completed')
      .order('employee_name');

    type EntityScore = { name: string; ratings: Record<string, number> };
    const employees: EntityScore[] = (records || []).map((r: Record<string, unknown>) => {
      const answers = (r.answers as Record<string, Record<string, unknown>>) || {};
      const ratings: Record<string, number> = {};
      for (const [qId, ans] of Object.entries(answers)) {
        if (ans && typeof ans === 'object' && 'rating' in ans) {
          const rating = (ans as Record<string, unknown>).rating;
          if (typeof rating === 'number' && rating > 0) ratings[qId] = rating;
        }
      }
      return { name: r.employee_name as string, ratings };
    });

    // === 获取供应商评分 ===
    const { data: vendors } = await supabase
      .from('vendors')
      .select('id, company_name, ratings')
      .order('company_name');

    const vendorList: EntityScore[] = (vendors || []).map((v: Record<string, unknown>) => ({
      name: v.company_name as string,
      ratings: (v.ratings as Record<string, number>) || {},
    }));

    // === 统计分析 ===
    function calcStats(qId: string) {
      const empScores = employees.map(e => e.ratings[qId]).filter((s): s is number => !!s);
      const venScores = vendorList.map(v => v.ratings[qId]).filter((s): s is number => !!s);
      const allScores = [...empScores, ...venScores];
      const avg = allScores.length > 0 ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;

      // 员工TOP3
      const empTop = employees
        .filter(e => e.ratings[qId])
        .sort((a, b) => b.ratings[qId] - a.ratings[qId])
        .slice(0, 3)
        .map(e => `${e.name}(${e.ratings[qId]}分)`)
        .join(', ');

      // 供应商TOP3
      const venTop = vendorList
        .filter(v => v.ratings[qId])
        .sort((a, b) => b.ratings[qId] - a.ratings[qId])
        .slice(0, 3)
        .map(v => `${v.name}(${v.ratings[qId]}分)`)
        .join(', ');

      return { avg: Math.round(avg * 100) / 100, empCount: empScores.length, venCount: venScores.length, empTop, venTop };
    }

    // === 创建 Excel ===
    const workbook = new ExcelJS.Workbook();
    workbook.creator = '天智院技术管理门户';
    workbook.created = new Date();

    const headerStyle = {
      font: { bold: true, size: 11, color: { argb: 'FFFFFFFF' } },
      fill: { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FF4F46E5' } },
      alignment: { horizontal: 'center' as const, vertical: 'middle' as const },
      border: {
        top: { style: 'thin' as const, color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin' as const, color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin' as const, color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin' as const, color: { argb: 'FFD1D5DB' } },
      },
    };

    const gapColor = { argb: 'FFFFCDD2' }; // 红色浅 - 缺口
    const strongColor = { argb: 'FFC8E6C9' }; // 绿色浅 - 强项

    // === Sheet1: 公司能力总览 ===
    const s1 = workbook.addWorksheet('公司能力总览');

    // 大类汇总
    s1.addRow(['一级分类', '能力项数', '已覆盖项数', '组织均分', '缺口项数(≤2分)', '强项项数(≥4分)']);
    s1.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));

    for (const major of ['规划设计咨询', '技术服务', '运营运维服务']) {
      const majorQs = capQuestions.filter((q: QItem) => getMajorCategory(q.category) === major);
      const covered = majorQs.filter((q: QItem) => calcStats(q.id).avg > 0).length;
      const avgs = majorQs.map((q: QItem) => calcStats(q.id).avg).filter((a: number) => a > 0);
      const orgAvg = avgs.length > 0 ? Math.round(avgs.reduce((a: number, b: number) => a + b, 0) / avgs.length * 100) / 100 : 0;
      const gaps = majorQs.filter((q: QItem) => calcStats(q.id).avg > 0 && calcStats(q.id).avg <= 2).length;
      const strong = majorQs.filter((q: QItem) => calcStats(q.id).avg >= 4).length;
      s1.addRow([major, majorQs.length, covered, orgAvg, gaps, strong]);
    }

    // 总计行
    const allAvgs = capQuestions.map((q: QItem) => calcStats(q.id).avg).filter((a: number) => a > 0);
    const totalAvg = allAvgs.length > 0 ? Math.round(allAvgs.reduce((a: number, b: number) => a + b, 0) / allAvgs.length * 100) / 100 : 0;
    s1.addRow(['合计', capQuestions.length,
      capQuestions.filter((q: QItem) => calcStats(q.id).avg > 0).length,
      totalAvg,
      capQuestions.filter((q: QItem) => { const s = calcStats(q.id); return s.avg > 0 && s.avg <= 2; }).length,
      capQuestions.filter((q: QItem) => calcStats(q.id).avg >= 4).length,
    ]);
    const lastRow = s1.getRow(s1.rowCount);
    lastRow.eachCell((cell) => { cell.font = { bold: true }; });

    s1.getColumn(1).width = 16;
    s1.getColumn(2).width = 12;
    s1.getColumn(3).width = 14;
    s1.getColumn(4).width = 12;
    s1.getColumn(5).width = 16;
    s1.getColumn(6).width = 16;

    // === Sheet2: 各项能力分析 ===
    const s2 = workbook.addWorksheet('各项能力分析');
    s2.addRow(['序号', '一级分类', '二级分类', '能力项', '组织均分', '评分人数', '供应商数', '重点员工', '重点供应商', '状态']);
    s2.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));

    let idx = 0;
    for (const sub of subOrder) {
      const items = subMap.get(sub) || [];
      for (const item of items) {
        idx++;
        const stats = calcStats(item.id);
        const status = stats.avg === 0 ? '未覆盖' : stats.avg <= 2 ? '缺口' : stats.avg >= 4 ? '强项' : '正常';
        const row = s2.addRow([idx, getMajorCategory(item.category), sub, item.title, stats.avg, stats.empCount, stats.venCount, stats.empTop, stats.venTop, status]);

        // 条件着色
        const statusCell = row.getCell(10);
        if (status === '缺口') statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: gapColor };
        else if (status === '强项') statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: strongColor };

        const avgCell = row.getCell(5);
        if (stats.avg > 0 && stats.avg <= 2) avgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: gapColor };
        else if (stats.avg >= 4) avgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: strongColor };
      }
    }

    s2.getColumn(1).width = 6;
    s2.getColumn(2).width = 14;
    s2.getColumn(3).width = 12;
    s2.getColumn(4).width = 20;
    s2.getColumn(5).width = 12;
    s2.getColumn(6).width = 12;
    s2.getColumn(7).width = 12;
    s2.getColumn(8).width = 30;
    s2.getColumn(9).width = 30;
    s2.getColumn(10).width = 10;

    // === Sheet3: 员工能力评分明细 ===
    const s3 = workbook.addWorksheet('员工能力评分');
    const empHeader = ['序号', '二级分类', '能力项', ...employees.map(e => e.name)];
    s3.addRow(empHeader);
    s3.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));

    idx = 0;
    for (const sub of subOrder) {
      const items = subMap.get(sub) || [];
      for (const item of items) {
        idx++;
        const row: (string | number)[] = [idx, sub, item.title];
        for (const emp of employees) {
          row.push(emp.ratings[item.id] || '');
        }
        s3.addRow(row);
      }
    }
    s3.getColumn(1).width = 6;
    s3.getColumn(2).width = 12;
    s3.getColumn(3).width = 20;
    for (let i = 0; i < employees.length; i++) s3.getColumn(4 + i).width = 12;

    // === Sheet4: 供应商能力评分明细 ===
    const s4 = workbook.addWorksheet('供应商能力评分');
    const venHeader = ['序号', '二级分类', '能力项', ...vendorList.map(v => v.name)];
    s4.addRow(venHeader);
    s4.getRow(1).eachCell((cell) => Object.assign(cell, headerStyle));

    idx = 0;
    for (const sub of subOrder) {
      const items = subMap.get(sub) || [];
      for (const item of items) {
        idx++;
        const row: (string | number)[] = [idx, sub, item.title];
        for (const ven of vendorList) {
          row.push(ven.ratings[item.id] || '');
        }
        s4.addRow(row);
      }
    }
    s4.getColumn(1).width = 6;
    s4.getColumn(2).width = 12;
    s4.getColumn(3).width = 20;
    for (let i = 0; i < vendorList.length; i++) s4.getColumn(4 + i).width = 16;

    // === Sheet5: AI分析建议 ===
    if (analysis_content) {
      const s5 = workbook.addWorksheet('AI分析建议');
      s5.getColumn(1).width = 120;

      const lines = (analysis_content as string).split('\n');
      for (const line of lines) {
        const cell = s5.addRow([line]).getCell(1);
        // 标题行着色
        if (line.startsWith('# ')) {
          cell.font = { bold: true, size: 16, color: { argb: 'FF1E293B' } };
        } else if (line.startsWith('## ')) {
          cell.font = { bold: true, size: 14, color: { argb: 'FF334155' } };
        } else if (line.startsWith('### ')) {
          cell.font = { bold: true, size: 12, color: { argb: 'FF475569' } };
        } else if (line.startsWith('- ') || line.startsWith('* ')) {
          cell.font = { size: 11 };
        }
      }
    }

    // === 生成 Buffer ===
    const buffer = await workbook.xlsx.writeBuffer();

    // 上传到 Storage
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').split('T').join('_').slice(0, 19);
    const filePath = `reports/company_analysis_${timestamp}.xlsx`;

    const { error: uploadError } = await supabase.storage
      .from('report-files')
      .upload(filePath, buffer, {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        upsert: true,
      });

    if (uploadError) {
      console.error('[Reports] R4上传失败:', uploadError.message);
    }

    // 保存报告记录
    const { data: reportRecord } = await supabase.from('generated_reports').insert({
      report_type: 'company_analysis',
      title: `公司技术能力分析报告 - ${now.toLocaleDateString('zh-CN')}`,
      file_path: uploadError ? null : filePath,
      file_format: 'xlsx',
      file_size: buffer.byteLength,
      summary: (analysis_content as string || '').slice(0, 500),
      status: 'completed',
    }).select().single();

    // 返回 Excel 文件
    const reportTitle = encodeURIComponent('公司技术能力分析报告');
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${reportTitle}_${now.toLocaleDateString('zh-CN')}.xlsx"`,
      },
    });
  } catch (err) {
    console.error('[Reports] R4生成异常:', err);
    return NextResponse.json({ success: false, error: '生成分析报告失败' }, { status: 500 });
  }
}
