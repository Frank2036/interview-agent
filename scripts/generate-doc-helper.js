import {
  Document, Paragraph, TextRun, HeadingLevel, AlignmentType,
  PageOrientation, Footer, Header, PageNumber,
  Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, convertInchesToTwip, Packer, TabStopType, TabStopPosition,
} from 'docx';
import { writeFileSync } from 'node:fs';

// ============ 公文格式常量 ============
const FONT_TITLE = '方正小标宋简体';
const FONT_HEADING1 = '黑体';
const FONT_HEADING2 = '楷体';
const FONT_BODY = '仿宋';
const FONT_EN = 'Times New Roman';

const SIZE_TITLE = 22;
const SIZE_HEADING1 = 16;
const SIZE_HEADING2 = 16;
const SIZE_BODY = 16;
const SIZE_TABLE = 12;

const LINE_SPACING = 28 * 20;

const PAGE_MARGIN = {
  top: convertInchesToTwip(37 / 25.4),
  bottom: convertInchesToTwip(35 / 25.4),
  left: convertInchesToTwip(28 / 25.4),
  right: convertInchesToTwip(26 / 25.4),
};

// ============ 段落构造器 ============
function p(text, opts = {}) {
  const {
    bold = false, font = FONT_BODY, size = SIZE_BODY,
    align = AlignmentType.JUSTIFIED, indent = null,
    spacingBefore = 0, spacingAfter = 0,
  } = opts;
  return new Paragraph({
    alignment: align,
    spacing: { line: LINE_SPACING, before: spacingBefore, after: spacingAfter, lineRule: 'exact' },
    indent: indent ? { firstLine: indent } : undefined,
    children: [new TextRun({ text, bold, font: { ascii: FONT_EN, eastAsia: font, hAnsi: FONT_EN }, size })],
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { line: LINE_SPACING, before: 240, after: 120, lineRule: 'exact' },
    children: [new TextRun({ text, bold: true, font: { ascii: FONT_EN, eastAsia: FONT_HEADING1, hAnsi: FONT_EN }, size: SIZE_HEADING1 })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { line: LINE_SPACING, before: 180, after: 100, lineRule: 'exact' },
    children: [new TextRun({ text, bold: true, font: { ascii: FONT_EN, eastAsia: FONT_HEADING2, hAnsi: FONT_EN }, size: SIZE_HEADING2 })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { line: LINE_SPACING, before: 120, after: 80, lineRule: 'exact' },
    children: [new TextRun({ text, bold: true, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY })],
  });
}

function centeredTitle(text, size = SIZE_TITLE, font = FONT_TITLE) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING * 2, before: 240, after: 240, lineRule: 'exact' },
    children: [new TextRun({ text, bold: true, font: { ascii: FONT_EN, eastAsia: font, hAnsi: FONT_EN }, size })],
  });
}

function tocItem(text, page = '') {
  return new Paragraph({
    spacing: { line: LINE_SPACING, before: 60, after: 60, lineRule: 'exact' },
    tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX, leader: 'dot' }],
    children: [
      new TextRun({ text, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY }),
      new TextRun({ text: '\t' + page, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY }),
    ],
  });
}

function tc(text, opts = {}) {
  const { bold = false, align = AlignmentType.LEFT, width = null, fillColor = null } = opts;
  return new TableCell({
    width: width ? { size: width, type: WidthType.PERCENTAGE } : undefined,
    shading: fillColor ? { type: ShadingType.CLEAR, fill: fillColor } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({
        alignment: align,
        spacing: { line: 320, lineRule: 'exact' },
        children: [new TextRun({ text, bold, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_TABLE })],
      }),
    ],
  });
}

function dataTable(headers, rows, widths = []) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, i) => tc(h, { bold: true, align: AlignmentType.CENTER, width: widths[i] || null, fillColor: 'D9D9D9' })),
  });
  const dataRows = rows.map(r => new TableRow({
    children: r.map((c, i) => tc(c, { align: AlignmentType.LEFT, width: widths[i] || null })),
  }));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top:    { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      left:   { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      right:  { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      insideVertical:   { style: BorderStyle.SINGLE, size: 4, color: '000000' },
    },
    rows: [headerRow, ...dataRows],
  });
}

function pageBreak() {
  return new Paragraph({ children: [new TextRun({ break: 1 })] });
}

function blank() {
  return new Paragraph({ children: [new TextRun('')] });
}

// ============ 封面、修订历史、目录 ============
function coverPage(title, subtitle, docNo, dateStr) {
  const rows = [];
  for (let i = 0; i < 8; i++) rows.push(blank());
  rows.push(centeredTitle(title));
  rows.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 600, after: 0, lineRule: 'exact' },
    children: [new TextRun({ text: subtitle, font: { ascii: FONT_EN, eastAsia: FONT_HEADING2, hAnsi: FONT_EN }, size: SIZE_HEADING2, bold: true })],
  }));
  for (let i = 0; i < 8; i++) rows.push(blank());
  rows.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 600, after: 0, lineRule: 'exact' },
    children: [new TextRun({ text: '编制单位：天智院', font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY })],
  }));
  rows.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 0, after: 0, lineRule: 'exact' },
    children: [new TextRun({ text: '文档编号：' + docNo, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY })],
  }));
  rows.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 0, after: 0, lineRule: 'exact' },
    children: [new TextRun({ text: '版本：v1.10.0', font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY })],
  }));
  rows.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: LINE_SPACING, before: 0, after: 0, lineRule: 'exact' },
    children: [new TextRun({ text: '日期：' + dateStr, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: SIZE_BODY })],
  }));
  return rows;
}

function revisionHistory() {
  const rows = [
    ['v1.0', '2024-08', '老吴', '初版发布：基础能力清单与访谈功能'],
    ['v1.1', '2025-01', '老吴', '增加知识库模块'],
    ['v1.2', '2025-04', '老吴', '升级为技术管理门户，新增首页驾驶舱与能力清单页'],
    ['v1.6', '2025-09', '老吴', '架构重构：拆分共享打分模块、结构化日志、缓存策略'],
    ['v1.7', '2025-12', '老吴', '结构变更：信创方案合并至定制开发，删除软件评测（43→40项）'],
    ['v1.8', '2026-02', '老吴', '结构变更：删除原"流通技术"，数据管理5→4项（40→38项）'],
    ['v1.9', '2026-05', '老吴', '增加账号体系、用户名登录、角色权限分离'],
    ['v1.10', '2026-07', '老吴', '完善手动录入、Word 自评估解析、离职标记、数据导出；删除"持续交付"（38→37项）'],
  ];
  return [
    h1('修订历史'),
    p('本文档随系统版本迭代持续更新，修订记录如下：'),
    blank(),
    dataTable(['版本', '日期', '作者', '主要修订内容'], rows, [10, 15, 15, 60]),
  ];
}

function tocSection(items) {
  const result = [h1('目  录'), blank()];
  items.forEach((it, i) => {
    const num = (i + 1).toString().padStart(2, '0');
    result.push(tocItem(num + '  ' + it.title, it.page || ''));
  });
  return result;
}

export {
  p, h1, h2, h3, centeredTitle, tocItem, tc, dataTable,
  pageBreak, blank, coverPage, revisionHistory, tocSection,
  PAGE_MARGIN, FONT_BODY, SIZE_BODY, LINE_SPACING, FONT_EN,
};