/**
 * 简单的Markdown到HTML渲染器
 * 用于访谈纪要和能力打分表的预览
 * 
 * 安全策略：先转义所有HTML特殊字符，再应用Markdown转换
 * 表格内仅允许<strong>/<em>标签，禁止其他HTML注入
 */

interface MarkdownRenderOptions {
  className?: string;
}

// 安全地转义HTML特殊字符
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 表格单元格内安全的粗体/斜体替换（已转义的 &lt; 等不会被误匹配）
function safeInlineFormat(cell: string): string {
  return cell
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

export function renderMarkdownToHtml(md: string, options?: MarkdownRenderOptions): string {
  if (!md) return '';

  let html = escapeHtml(md);

  // 表格处理（必须在其他处理之前）
  html = renderTables(html);

  // 标题
  html = html.replace(/^#### (.+)$/gm, '<h4 style="color:#e2e8f0;margin:14px 0 6px;font-weight:700;font-size:14px">$1</h4>');
  html = html.replace(/^### (.+)$/gm, '<h3 style="color:#e2e8f0;margin:16px 0 8px;font-weight:700;font-size:15px">$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2 style="color:#f1f5f9;margin:20px 0 10px;font-weight:700;font-size:17px">$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1 style="color:#f1f5f9;margin:24px 0 12px;font-weight:700;font-size:20px">$1</h1>');

  // 水平线
  html = html.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #334155;margin:16px 0">');

  // 粗体和斜体
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong style="color:#f1f5f9"><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong style="color:#f1f5f9">$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // 引用
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote style="border-left:3px solid #475569;padding-left:12px;color:#94a3b8;margin:12px 0">$1</blockquote>');

  // 无序列表
  html = html.replace(/^- (.+)$/gm, '<li style="margin:4px 0;line-height:1.8;color:#cbd5e1">$1</li>');
  html = html.replace(/((?:<li style="[^"]*">.*<\/li>\n?)+)/g, '<ul style="color:#cbd5e1;padding-left:20px;margin:8px 0">$1</ul>');

  // 有序列表
  html = html.replace(/^\d+\. (.+)$/gm, '<li style="margin:4px 0;line-height:1.8;color:#cbd5e1">$1</li>');

  // 段落：将连续的非标签行包裹在<p>中
  html = html.replace(/^(?!<[hulob]|<li|<hr|<table|<thead|<tbody|<tr|<th|<td|<blockquote)(.+)$/gm, '<p style="color:#cbd5e1;line-height:1.8;margin:8px 0">$1</p>');

  // 合并空行
  html = html.replace(/<p><\/p>/g, '');

  const className = options?.className ? ` class="${options.className}"` : ' class="markdown-preview"';
  return `<div${className}>${html}</div>`;
}

function renderTables(text: string): string {
  // 匹配Markdown表格
  const tableRegex = /(\|.+\|[\r\n]+\|[-| :]+\|[\r\n]+((?:\|.+\|[\r\n]*)+))/g;
  
  return text.replace(tableRegex, (match) => {
    const lines = match.trim().split('\n').filter(line => line.trim());
    if (lines.length < 2) return match;

    // 表头
    const headerCells = lines[0].split('|').filter(c => c.trim()).map(c => c.trim());
    
    // 跳过分隔行
    const dataLines = lines.slice(2);
    const rows = dataLines.map(line => {
      const cells = line.split('|').filter(c => c.trim()).map(c => c.trim());
      return cells;
    });

    let table = '<table style="width:100%;border-collapse:collapse;margin:12px 0"><thead><tr>';
    headerCells.forEach(cell => {
      table += `<th style="background:#1e293b;color:#94a3b8;padding:8px 12px;border:1px solid #334155;text-align:left;font-size:12px;font-weight:600">${safeInlineFormat(cell)}</th>`;
    });
    table += '</tr></thead><tbody>';

    rows.forEach(row => {
      table += '<tr>';
      row.forEach(cell => {
        table += `<td style="background:#0f172a;color:#cbd5e1;padding:8px 12px;border:1px solid #334155;font-size:13px;line-height:1.6">${safeInlineFormat(cell)}</td>`;
      });
      table += '</tr>';
    });

    table += '</tbody></table>';
    return table;
  });
}
