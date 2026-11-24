import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth } from '@/lib/auth';
import ExcelJS from 'exceljs';

const EXCLUDED_CATEGORIES = ['工作背景与职责', '其他'];

export async function POST(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;

  try {
    const { report_type } = await request.json();

    if (!['employee_capability', 'vendor_capability', 'expert_capability'].includes(report_type)) {
      return NextResponse.json({ success: false, error: '无效的报告类型' }, { status: 400 });
    }

    // manager 和 viewer 只能生成供应商/专家报告
    if ((auth.role === 'manager' || auth.role === 'viewer') && !['vendor_capability', 'expert_capability'].includes(report_type)) {
      return NextResponse.json({ success: false, error: '无权限生成此类型报告' }, { status: 403 });
    }

    const supabase = getSupabaseClient();

    // 获取能力项
    const { data: questions, error: qError } = await supabase
      .from('interview_questions')
      .select('id, category, title, question_order')
      .order('category')
      .order('question_order');

    if (qError || !questions) {
      console.error('[Reports] 获取问题失败:', qError?.message);
      return NextResponse.json({ success: false, error: `获取问题失败: ${qError?.message || '无数据'}` }, { status: 500 });
    }

    const capabilityQuestions = questions.filter(
      (q: { category: string }) => !EXCLUDED_CATEGORIES.includes(q.category)
    );

    // 构建分类映射
    type QuestionItem = { id: string; category: string; title: string; question_order: number };
    const categoryMap = new Map<string, QuestionItem[]>();
    const majorCategoryMap = new Map<string, string>();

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

    for (const q of capabilityQuestions) {
      const major = getMajorCategory(q.category);
      const sub = getSubName(q.category);
      majorCategoryMap.set(q.id, major);
      if (!categoryMap.has(sub)) categoryMap.set(sub, []);
      categoryMap.get(sub)!.push(q as QuestionItem);
    }

    // 构建能力项列表（按大类+子类+顺序）
    const orderedSubs: string[] = [];
    const majorOrder = ['规划设计咨询', '技术服务', '运营运维服务'];
    const techSubOrder = ['基础设施', '数据管理', '人工智能', '应用系统', '行业方案', '定制开发'];

    for (const major of majorOrder) {
      if (major === '技术服务') {
        for (const sub of techSubOrder) {
          if (categoryMap.has(sub)) orderedSubs.push(sub);
        }
      } else {
        for (const [sub, items] of categoryMap) {
          if (items.length > 0 && getMajorCategory(items[0].category) === major) {
            orderedSubs.push(sub);
          }
        }
      }
    }

    // 获取评分主体数据
    let entities: { name: string; ratings: Record<string, number>; info?: Record<string, string> }[] = [];

    if (report_type === 'employee_capability') {
      const { data: records } = await supabase
        .from('interview_records')
        .select('id, employee_name, answers, department, position, interview_date, created_at')
        .eq('status', 'completed')
        .order('employee_name');
      
      entities = (records || []).map((r: Record<string, unknown>) => {
        const answers = (r.answers as Record<string, Record<string, unknown>>) || {};
        const ratings: Record<string, number> = {};
        for (const [qId, ans] of Object.entries(answers)) {
          if (ans && typeof ans === 'object' && 'rating' in ans) {
            const rating = (ans as Record<string, unknown>).rating;
            if (typeof rating === 'number' && rating > 0) ratings[qId] = rating;
          }
        }
        return {
          name: r.employee_name as string,
          ratings,
          info: {
            '部门': (r.department as string) || '',
            '职位': (r.position as string) || '',
            '调研日期': r.interview_date ? String(r.interview_date).split('T')[0] : (r.created_at ? String(r.created_at).split('T')[0] : ''),
          },
        };
      });
    } else if (report_type === 'vendor_capability') {
      const { data: vendors } = await supabase
        .from('vendors')
        .select('id, company_name, ratings, tags, field, core_products, core_advantages')
        .order('company_name');

      entities = (vendors || []).map((v: Record<string, unknown>) => ({
        name: v.company_name as string,
        ratings: (v.ratings as Record<string, number>) || {},
        info: {
          '擅长领域': (v.field as string) || '',
          '核心产品': (v.core_products as string) || '',
          '核心优势': (v.core_advantages as string) || '',
          '标签': Array.isArray(v.tags) ? (v.tags as string[]).join(', ') : '',
        },
      }));
    } else {
      const { data: experts } = await supabase
        .from('experts')
        .select('id, name, organization, title, field, contact_phone, contact_email, ratings')
        .order('name');

      entities = (experts || []).map((e: Record<string, unknown>) => ({
        name: e.name as string,
        ratings: (e.ratings as Record<string, number>) || {},
        info: {
          '单位': (e.organization as string) || '',
          '职称': (e.title as string) || '',
          '领域': (e.field as string) || '',
          '联系电话': (e.contact_phone as string) || '',
          '邮箱': (e.contact_email as string) || '',
        },
      }));
    }

    // 创建 Excel
    const workbook = new ExcelJS.Workbook();
    workbook.creator = '天智院技术管理门户';
    workbook.created = new Date();

    // Sheet1: 能力评分
    const sheet = workbook.addWorksheet('能力评分');

    // 表头
    const headerRow = ['序号', '一级分类', '二级分类', '能力项'];
    for (const entity of entities) {
      headerRow.push(entity.name);
    }
    sheet.addRow(headerRow);

    // 样式：表头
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

    const firstRow = sheet.getRow(1);
    firstRow.eachCell((cell) => {
      Object.assign(cell, headerStyle);
    });

    // 数据行
    let rowNum = 0;
    const scoreColors: Record<number, string> = {
      1: 'FFFFF3CD', // 1分 黄色
      2: 'FFFFE0B2', // 2分 橙色浅
      3: 'FFC8E6C9', // 3分 绿色浅
      4: 'FFA5D6A7', // 4分 绿色
      5: 'FF66BB6A', // 5分 绿色深
    };

    for (const sub of orderedSubs) {
      const items = categoryMap.get(sub) || [];
      for (const item of items) {
        rowNum++;
        const row: (string | number)[] = [rowNum, majorCategoryMap.get(item.id) || '', sub, item.title];
        for (const entity of entities) {
          const score = entity.ratings[item.id];
          row.push(score || '');
        }
        const addedRow = sheet.addRow(row);

        // 评分单元格着色
        for (let i = 4; i < 4 + entities.length; i++) {
          const cell = addedRow.getCell(i + 1);
          const val = cell.value as number;
          if (val && scoreColors[val]) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: scoreColors[val] },
            };
          }
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      }
    }

    // 列宽
    sheet.getColumn(1).width = 6;
    sheet.getColumn(2).width = 14;
    sheet.getColumn(3).width = 12;
    sheet.getColumn(4).width = 20;
    for (let i = 0; i < entities.length; i++) {
      sheet.getColumn(5 + i).width = 12;
    }

    // Sheet2: 信息表
    const infoSheet = workbook.addWorksheet(report_type === 'employee_capability' ? '员工信息' : report_type === 'vendor_capability' ? '供应商信息' : '专家信息');

    if (entities.length > 0 && entities[0].info) {
      const infoHeaders = ['姓名', ...Object.keys(entities[0].info)];
      infoSheet.addRow(infoHeaders);
      const infoFirstRow = infoSheet.getRow(1);
      infoFirstRow.eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });

      for (const entity of entities) {
        infoSheet.addRow([entity.name, ...Object.values(entity.info || {})]);
      }

      infoSheet.getColumn(1).width = 20;
      for (let i = 0; i < Object.keys(entities[0].info || {}).length; i++) {
        infoSheet.getColumn(2 + i).width = 18;
      }
    }

    // 生成 Buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // 上传到 Storage
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').split('T').join('_').slice(0, 19);
    const typePrefix = report_type.replace('_capability', '');
    const fileName = `${typePrefix}_capability_${timestamp}.xlsx`;
    const filePath = `reports/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('report-files')
      .upload(filePath, buffer, {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        upsert: true,
      });

    if (uploadError) {
      console.error('[Reports] 上传失败:', uploadError.message);
      // 仍然返回文件给前端下载
    }

    // 保存报告记录
    const titleMap: Record<string, string> = {
      employee_capability: '员工能力清单总表',
      vendor_capability: '供应商能力清单总表',
      expert_capability: '专家能力清单总表',
    };

    await supabase.from('generated_reports').insert({
      report_type,
      title: `${titleMap[report_type]} - ${now.toLocaleDateString('zh-CN')}`,
      file_path: uploadError ? null : filePath,
      file_format: 'xlsx',
      file_size: buffer.byteLength,
      status: 'completed',
    }).select();

    // 返回 Excel 文件
    const reportTitle = encodeURIComponent(titleMap[report_type]);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${reportTitle}_${now.toLocaleDateString('zh-CN')}.xlsx"`,
      },
    });
  } catch (err) {
    console.error('[Reports] Excel生成异常:', err);
    return NextResponse.json({ success: false, error: '生成报告失败' }, { status: 500 });
  }
}
