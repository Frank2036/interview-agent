import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRole } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ success: false, error: '请上传文件' }, { status: 400 });
    }

    if (!file.name.endsWith('.docx')) {
      return NextResponse.json({ success: false, error: '仅支持.docx格式文件，请将.doc另存为.docx后重试' }, { status: 400 });
    }

    // 动态导入 mammoth（避免 SSR 问题）
    const mammoth = await import('mammoth');

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await mammoth.convertToHtml({ buffer });
    const html = result.value;

    // 解析基本信息（姓名、部门、岗位）
    // 按表格单元格逐对提取：label→value
    let employeeName = '';
    let department = '';
    let position = '';

    const firstTableMatch = html.match(/<table>[\s\S]*?<\/table>/);
    if (firstTableMatch) {
      const rowMatches = firstTableMatch[0].match(/<tr>[\s\S]*?<\/tr>/g);
      if (rowMatches) {
        const allCells: string[] = [];
        for (const row of rowMatches) {
          const cells = row.match(/<td[^>]*>[\s\S]*?<\/td>/g);
          if (cells) {
            allCells.push(...cells.map(c => c.replace(/<[^>]+>/g, '').trim()));
          }
        }
        // 逐对查找：label后紧跟的单元格是value
        for (let i = 0; i < allCells.length - 1; i++) {
          const label = allCells[i].replace(/[\s]/g, '');
          if (label === '姓名') employeeName = allCells[i + 1];
          else if (label === '部门') department = allCells[i + 1];
          else if (label === '岗位/职位' || label === '岗位') position = allCells[i + 1];
        }
      }
    }

    // 找到评估表格（最后一个<table>，且行数最多）
    const tables = html.match(/<table>[\s\S]*?<\/table>/g);
    if (!tables || tables.length === 0) {
      return NextResponse.json({ success: false, error: '未找到评估表格' }, { status: 400 });
    }

    // 选择行数最多的表格作为评估表
    let assessmentTable = tables[tables.length - 1];
    let maxRows = 0;
    for (const table of tables) {
      const rows = table.match(/<tr>[\s\S]*?<\/tr>/g);
      if (rows && rows.length > maxRows) {
        maxRows = rows.length;
        assessmentTable = table;
      }
    }

    const tableRows = assessmentTable.match(/<tr>[\s\S]*?<\/tr>/g);
    if (!tableRows) {
      return NextResponse.json({ success: false, error: '评估表格格式异常' }, { status: 400 });
    }

    // 解析评分表格
    const ratings: Record<string, number> = {};
    const ratingsByIndex: { index: number; score: number; name: string }[] = [];

    for (const row of tableRows) {
      const cells = row.match(/<td[^>]*>[\s\S]*?<\/td>/g);
      if (!cells || cells.length < 4) continue; // 至少有序号+名称+2个评分框

      // 提取单元格文本
      const cellTexts = cells.map(c => c.replace(/<[^>]+>/g, '').trim());

      // 跳过表头行（包含"序号""能力项"等）
      if (cellTexts[0] === '序号' || cellTexts.some(c => c.includes('等级') || c.includes('名称'))) {
        continue;
      }

      // 找到含☑的单元格，确定评分
      const checkMark = '☑';
      const emptyMark = '□';
      let checkedIdx = -1;
      let scoreCellCount = 0;
      let scoreCellStart = -1;

      // 从后往前找连续的评分单元格区域（□/☑）
      for (let i = cellTexts.length - 1; i >= 0; i--) {
        const t = cellTexts[i];
        if (t === checkMark || t === emptyMark) {
          if (scoreCellStart === -1) scoreCellStart = i;
          if (t === checkMark) checkedIdx = scoreCellCount;
          scoreCellCount++;
        } else if (scoreCellStart !== -1) {
          break; // 已找到评分区域，遇到非评分单元格停止
        }
      }

      if (scoreCellCount === 0 || checkedIdx === -1) continue; // 没有评分或没有勾选

      // 评分 = 勾选在评分区域的位置（从0开始）
      // 因为从后往前计数，需要反转
      const actualScore = scoreCellCount - 1 - checkedIdx;

      // 提取序号和能力项名称
      // 格式可能是：
      // [序号, 维度, 能力项名称, □, □, ☑, ...] — 有维度列
      // [序号, 能力项名称, □, □, ☑, ...] — 无维度列（rowspan后）
      const firstScoreIdx = scoreCellStart - scoreCellCount + 1;
      const nonScoreCells = cellTexts.slice(0, firstScoreIdx);

      // 最后一个非评分单元格是能力项名称
      const capabilityName = nonScoreCells[nonScoreCells.length - 1] || '';

      // 提取序号
      const indexStr = nonScoreCells[0] || '';
      const indexNum = parseInt(indexStr, 10);

      if (capabilityName && actualScore >= 0 && actualScore <= 5) {
        ratings[capabilityName] = actualScore;
        if (!isNaN(indexNum)) {
          ratingsByIndex.push({ index: indexNum, score: actualScore, name: capabilityName });
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ratings,
        ratingsByIndex,
        employeeName,
        department,
        position,
        totalParsed: Object.keys(ratings).length,
        rawTextPreview: html.substring(0, 500),
      },
    });
  } catch (error) {
    console.error('解析Word文件失败:', error);
    return NextResponse.json(
      { success: false, error: `解析失败: ${(error as Error).message}` },
      { status: 500 }
    );
  }
}
