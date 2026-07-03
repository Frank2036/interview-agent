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

    const { data, error } = await client
      .from('interview_records')
      .select('*')
      .order('employee_name', { ascending: true });

    if (error) throw new Error(`查询失败: ${error.message}`);

    const records = data || [];
    const now = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });

    const sections: string[] = [];
    sections.push(`# 天智院技术管理门户 - 数据导出`);
    sections.push(`导出时间：${now}`);
    sections.push(`访谈记录数：${records.length}`);
    sections.push('');

    let sectionIndex = 0;

    // 一、访谈纪要
    if (includeSummary) {
      sectionIndex++;
      sections.push(`## ${toChineseNum(sectionIndex)}、访谈纪要`);
      sections.push('');

      for (const record of records) {
        const name = record.employee_name || '未知';
        const dept = record.department || '';
        const position = record.position || '';
        const type = getInterviewTypeLabel(record.interview_type);
        const date = record.interview_date || '';

        sections.push(`### ${name}${dept ? `（${dept}${position ? '/' + position : ''}）` : ''}`);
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

        sections.push(`### ${name}`);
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
