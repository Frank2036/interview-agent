import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAdminRole } from '@/lib/auth';
import { SCORE_LEVELS } from '@/app/api/generate/score-prompt';

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const includeSummary = searchParams.get('summary') !== 'false';
    const includeScoreTable = searchParams.get('scoreTable') !== 'false';
    const includeScoringStandard = searchParams.get('scoringStandard') !== 'false';

    const includeVendor = searchParams.get('vendor') !== 'false';
    const includeExpert = searchParams.get('expert') !== 'false';

    const { data, error } = await client
      .from('interview_records')
      .select('*')
      .order('employee_name', { ascending: true });

    if (error) throw new Error(`查询失败: ${error.message}`);

    const records = data || [];

    // 统计在职/离职
    const activeRecords = records.filter((r: Record<string, unknown>) => r.active !== false);
    const inactiveRecords = records.filter((r: Record<string, unknown>) => r.active === false);

    const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });

    const sections: string[] = [];
    sections.push(`# 天智院技术管理门户 - 数据导出`);
    sections.push(`导出时间：${now}`);
    sections.push(`访谈记录数：${records.length}（在职 ${activeRecords.length} 人，已离职 ${inactiveRecords.length} 人）`);
    let questionMap: Record<string, { category: string; subCategory: string; title: string }> = {};
    if (includeVendor || includeExpert) {
      const { data: questions } = await client
        .from('interview_questions')
        .select('id, category, title');
      if (questions) {
        for (const q of questions) {
          // category 格式：独立大类名 或 "技术能力-子类名"
          const cat = q.category || '';
          let majorCat = cat;
          let subCat = cat;
          if (cat.startsWith('技术能力-')) {
            majorCat = '技术服务';
            subCat = cat.replace('技术能力-', '');
          }
          questionMap[q.id] = { category: majorCat, subCategory: subCat, title: q.title || '' };
        }
      }
    }

    sections.push('');

    let sectionIndex = 0;

    // 一、访谈纪要
    if (includeSummary) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、访谈纪要`);
      sections.push('');

      for (const record of records) {
        const name = record.employee_name || '未知';
        const isResigned = record.active === false;
        const dept = record.department || '';
        const position = record.position || '';
        const type = getInterviewTypeLabel(record.interview_type);
        const date = record.interview_date || '';

        sections.push(`### ${name}${isResigned ? '（已离职）' : ''}${dept ? `（${dept}${position ? '/' + position : ''}）` : ''}`);
        sections.push(`访谈类型：${type}${date ? ' | 访谈日期：' + date : ''}`);
        sections.push('');

        if (record.summary_md) {
          sections.push(record.summary_md as string);
        } else {
          sections.push('*暂无纪要*');
        }
        sections.push('');
        sections.push('---');
        sections.push('');
      }
    }

    // 二、打分表
    if (includeScoreTable) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、打分表`);
      sections.push('');

      for (const record of records) {
        const name = record.employee_name || '未知';
        const isResigned = record.active === false;

        sections.push(`### ${name}${isResigned ? '（已离职）' : ''}`);
        sections.push('');

        if (record.score_table_md) {
          sections.push(record.score_table_md as string);
        } else {
          sections.push('*暂无打分表*');
        }
        sections.push('');
        sections.push('---');
        sections.push('');
      }
    }

    // 三、评分标准说明
    if (includeScoringStandard) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、评分标准说明`);
      sections.push('');
      sections.push('| 等级 | 名称 | 描述 |');
      sections.push('|------|------|------|');
      for (const level of SCORE_LEVELS) {
        sections.push(`| ${level.score}分 | ${level.level} | ${level.description} |`);
      }
      sections.push('');
      sections.push('> "领导过"指担任该项目的项目经理，或大型项目中的子项目经理，对交付结果负主要责任。仅参与项目（配合实施、协助开发、监理团队普通成员等），最高评2分。');
      sections.push('>');
      sections.push('> 表述模糊无法判断角色时，默认按2分（参与）处理。');
    }

    // 四、供应商能力评估
    if (includeVendor) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、供应商能力评估`);
      sections.push('');

      const { data: vendors, error: vendorError } = await client
        .from('vendors')
        .select('*')
        .order('company_name', { ascending: true });

      if (vendorError) throw new Error(`查询供应商失败: ${vendorError.message}`);

      const vendorList = vendors || [];
      if (vendorList.length === 0) {
        sections.push('*暂无供应商数据*');
      } else {
        sections.push(`供应商数量：${vendorList.length}`);
        sections.push('');

        for (const vendor of vendorList) {
          sections.push(`### ${vendor.company_name}`);
          const meta: string[] = [];
          if (vendor.direction) meta.push(`方向：${vendor.direction}`);
          if (vendor.field) meta.push(`领域：${vendor.field}`);
          if (vendor.qualification) meta.push(`资质：${vendor.qualification}`);
          if (vendor.contact_person) meta.push(`联系人：${vendor.contact_person}`);
          if (vendor.contact_phone) meta.push(`电话：${vendor.contact_phone}`);
          if (meta.length > 0) sections.push(meta.join(' | '));
          if (vendor.core_products) sections.push(`**核心产品**：${vendor.core_products}`);
          if (vendor.core_advantages) sections.push(`**核心优势**：${vendor.core_advantages}`);
          if (vendor.rating_basis) sections.push(`**评分依据**：${vendor.rating_basis}`);
          sections.push('');

          if (vendor.ratings && typeof vendor.ratings === 'object') {
            sections.push('| 能力大类 | 能力子类 | 能力项 | 评分 | 等级 |');
            sections.push('|----------|----------|--------|------|------|');
            const ratings = vendor.ratings as Record<string, number>;
            const sortedEntries = Object.entries(ratings).sort((a, b) => {
              const qA = questionMap[a[0]];
              const qB = questionMap[b[0]];
              if (!qA || !qB) return 0;
              return qA.category.localeCompare(qB.category) || qA.subCategory.localeCompare(qB.subCategory) || qA.title.localeCompare(qB.title);
            });
            for (const [qid, score] of sortedEntries) {
              const q = questionMap[qid];
              const cat = q ? q.category : '未知';
              const subCat = q ? q.subCategory : '';
              const title = q ? q.title : qid;
              const levelName = getLevelName(score);
              sections.push(`| ${cat} | ${subCat} | ${title} | ${score} | ${levelName} |`);
            }
          } else {
            sections.push('*暂无评分*');
          }
          sections.push('');
          sections.push('---');
          sections.push('');
        }
      }
    }

    // 五、专家能力评估
    if (includeExpert) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、专家能力评估`);
      sections.push('');

      const { data: experts, error: expertError } = await client
        .from('experts')
        .select('*')
        .order('name', { ascending: true });

      if (expertError) throw new Error(`查询专家失败: ${expertError.message}`);

      const expertList = experts || [];
      if (expertList.length === 0) {
        sections.push('*暂无专家数据*');
      } else {
        sections.push(`专家数量：${expertList.length}`);
        sections.push('');

        for (const expert of expertList) {
          sections.push(`### ${expert.name}`);
          const meta: string[] = [];
          if (expert.organization) meta.push(`机构：${expert.organization}`);
          if (expert.title) meta.push(`职务：${expert.title}`);
          if (expert.field) meta.push(`领域：${expert.field}`);
          if (expert.contact_phone) meta.push(`电话：${expert.contact_phone}`);
          if (meta.length > 0) sections.push(meta.join(' | '));
          sections.push('');

          if (expert.ratings && typeof expert.ratings === 'object') {
            sections.push('| 能力大类 | 能力子类 | 能力项 | 评分 | 等级 |');
            sections.push('|----------|----------|--------|------|------|');
            const ratings = expert.ratings as Record<string, number>;
            const sortedEntries = Object.entries(ratings).sort((a, b) => {
              const qA = questionMap[a[0]];
              const qB = questionMap[b[0]];
              if (!qA || !qB) return 0;
              return qA.category.localeCompare(qB.category) || qA.subCategory.localeCompare(qB.subCategory) || qA.title.localeCompare(qB.title);
            });
            for (const [qid, score] of sortedEntries) {
              const q = questionMap[qid];
              const cat = q ? q.category : '未知';
              const subCat = q ? q.subCategory : '';
              const title = q ? q.title : qid;
              const levelName = getLevelName(score);
              sections.push(`| ${cat} | ${subCat} | ${title} | ${score} | ${levelName} |`);
            }
          } else {
            sections.push('*暂无评分*');
          }
          sections.push('');
          sections.push('---');
          sections.push('');
        }
      }
    }

    const markdown = sections.join('\n');
    const filename = `天智院技术管理门户-数据导出-${new Date().toISOString().slice(0, 10)}.md`;

    return new NextResponse(markdown, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (error) {
    console.error('导出失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

function getInterviewTypeLabel(type: unknown): string {
  const map: Record<string, string> = {
    employee: '员工访谈',
    vendor: '供应商访谈',
    expert: '专家访谈',
  };
  return map[(type as string) || ''] || '未知';
}

function toChineseNum(n: number): string {
  const nums = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  return nums[n] || String(n);
}

function getLevelName(score: number): string {
  const level = SCORE_LEVELS.find(l => l.score === score);
  return level ? level.level : '未知';
}
