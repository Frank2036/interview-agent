/**
 * 简单的Markdown到HTML渲染器
 * 用于访谈纪要和能力打分表的预览
 */

interface MarkdownRenderOptions {
  className?: string;
}

export function renderMarkdownToHtml(md: string, options?: MarkdownRenderOptions): string {
  if (!md) return '';

  let html = md;

  // 转义HTML特殊字符（保留Markdown语法）
  html = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // 表格处理（必须在其他处理之前）
  html = renderTables(html);

  // 标题
  html = html.replace(/^#### (.+)$/gm, '<h4>$1</h4>');
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

  // 水平线
  html = html.replace(/^---+$/gm, '<hr>');

  // 粗体和斜体
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // 引用
  html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

  // 无序列表
  html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
  html = html.replace(/((?:<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

  // 有序列表
  html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

  // 段落：将连续的非标签行包裹在<p>中
  html = html.replace(/^(?!<[hulob]|<li|<hr|<table|<thead|<tbody|<tr|<th|<td|<blockquote)(.+)$/gm, '<p>$1</p>');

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

    let table = '<table><thead><tr>';
    headerCells.forEach(cell => {
      table += `<th>${cell}</th>`;
    });
    table += '</tr></thead><tbody>';

    rows.forEach(row => {
      table += '<tr>';
      row.forEach(cell => {
        // 处理单元格内的粗体和斜体
        let content = cell.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        content = content.replace(/\*(.+?)\*/g, '<em>$1</em>');
        table += `<td>${content}</td>`;
      });
      table += '</tr>';
    });

    table += '</tbody></table>';
    return table;
  });
}
