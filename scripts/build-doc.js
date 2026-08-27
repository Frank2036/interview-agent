import {
  Document, Paragraph, TextRun, AlignmentType,
  Footer, Header, PageNumber, Packer,
} from 'docx';
import { writeFileSync } from 'node:fs';
import {
  coverPage, revisionHistory, tocSection,
  PAGE_MARGIN, FONT_BODY, FONT_EN,
} from './generate-doc-helper.js';

export async function buildDoc({ coverTitle, coverSubtitle, docNo, dateStr, docTitle, sections, tocItems, outPath }) {
  const children = [
    ...coverPage(coverTitle, coverSubtitle, docNo, dateStr),
    new Paragraph({ children: [new TextRun({ break: 1 })] }),
    ...revisionHistory(),
    new Paragraph({ children: [new TextRun({ break: 1 })] }),
    ...tocSection(tocItems),
    new Paragraph({ children: [new TextRun({ break: 1 })] }),
    ...sections,
  ];
  const doc = new Document({
    creator: '天智院',
    title: coverTitle,
    sections: [{
      properties: { page: { margin: PAGE_MARGIN } },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: docTitle, font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: 10 })],
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ children: [PageNumber.CURRENT], font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: 10 }),
              new TextRun({ text: ' / ', font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: 10 }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font: { ascii: FONT_EN, eastAsia: FONT_BODY, hAnsi: FONT_EN }, size: 10 }),
            ],
          })],
        }),
      },
      children,
    }],
  });
  const buffer = await Packer.toBuffer(doc);
  writeFileSync(outPath, buffer);
  console.log(`✓ 已生成：${outPath}  (${(buffer.length / 1024).toFixed(1)} KB)`);
}