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
      return NextResponse.json({ success: false, error: '仅支持.docx格式文件' }, { status: 400 });
    }

    // 动态导入 mammoth（避免 SSR 问题）
    const mammoth = await import('mammoth');

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await mammoth.extractRawText({ buffer });

    const text = result.value;
    const lines = text.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);

    // 解析评分：查找含勾选标记的行
    // 勾选标记：☑ ✓ ■ ● ★ ◉ ⬛ 以及 [x] [X] [√]
    const checkPatterns = /[☑✓■●★◉⬛]|\[x\]|\[X\]|\[√\]/;
    // 空框标记：□ ○ ☐ ▭ □ 以及 [ ] [ ]
    const emptyPatterns = /[□○☐▭]|\[ \]/;

    const ratings: Record<string, number> = {};

    for (const line of lines) {
      // 查找含勾选标记的行
      if (!checkPatterns.test(line)) continue;

      // 计算勾选位置：找到所有勾选/空框标记
      const positions: { index: number; checked: boolean }[] = [];
      let searchIdx = 0;

      while (searchIdx < line.length) {
        const rest = line.substring(searchIdx);
        const checkMatch = rest.match(new RegExp(checkPatterns.source));
        const emptyMatch = rest.match(new RegExp(emptyPatterns.source));

        let nextMatch: { index: number; length: number; checked: boolean } | null = null;

        if (checkMatch && checkMatch.index !== undefined) {
          nextMatch = { index: searchIdx + checkMatch.index, length: checkMatch[0].length, checked: true };
        }
        if (emptyMatch && emptyMatch.index !== undefined) {
          const emptyPos = searchIdx + emptyMatch.index;
          if (!nextMatch || emptyPos < nextMatch.index) {
            nextMatch = { index: emptyPos, length: emptyMatch[0].length, checked: false };
          }
        }

        if (nextMatch) {
          positions.push({ index: nextMatch.index, checked: nextMatch.checked });
          searchIdx = nextMatch.index + nextMatch.length;
        } else {
          break;
        }
      }

      if (positions.length === 0) continue;

      // 评分等级 = 勾选标记在所有标记中的位置（从0开始）
      const checkedPositions = positions.filter(p => p.checked);
      if (checkedPositions.length !== 1) continue; // 必须恰好一个勾选

      const checkedIdx = positions.indexOf(checkedPositions[0]);
      const score = checkedIdx; // 0-5

      // 提取能力项名称：行首到第一个标记之前
      const firstMarkIdx = positions[0].index;
      const namePart = line.substring(0, firstMarkIdx).trim();

      // 去掉序号（如 "1. " "1、" "1 "）
      const nameMatch = namePart.match(/^\d+[.、\s]+(.+)/);
      const capabilityName = nameMatch ? nameMatch[1].trim() : namePart;

      if (capabilityName && score >= 0 && score <= 5) {
        ratings[capabilityName] = score;
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        ratings,
        totalParsed: Object.keys(ratings).length,
        rawTextPreview: text.substring(0, 500),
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
