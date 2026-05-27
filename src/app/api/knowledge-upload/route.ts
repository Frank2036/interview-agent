// 文件上传可能耗时较长
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { uploadFile } from '@/lib/storage';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole } from '@/lib/auth';

/** 文件类型对应的正确MIME类型（用于修正浏览器传递的通用MIME） */
const CORRECT_MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown',
  txt: 'text/plain',
};

/** 支持的MIME类型 */
const ALLOWED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/markdown': 'md',
  'text/plain': 'txt',
  'text/x-markdown': 'md',
};

/** 通过文件扩展名推断类型（当MIME类型为通用类型时使用） */
function getFileTypeByExtension(fileName: string): string | null {
  const ext = fileName.toLowerCase().split('.').pop();
  const extMap: Record<string, string> = {
    pdf: 'pdf',
    doc: 'doc',
    docx: 'docx',
    md: 'md',
    markdown: 'md',
    txt: 'txt',
  };
  return ext ? extMap[ext] || null : null;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

/** POST /api/knowledge-upload — 上传文件 + 提取内容 + 创建文档记录 */
export async function POST(request: NextRequest) {
  try {
    const adminCheck = await requireAdminRole(request);
    if (adminCheck instanceof Response) return adminCheck;

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const title = formData.get('title') as string | null;
    const linkedCapabilitiesRaw = formData.get('linked_capabilities') as string | null;
    const securityLevel = formData.get('security_level') as string | null;
    const createdBy = formData.get('created_by') as string | null;
    const knowledgeCategoryRaw = formData.get('knowledge_category') as string | null;

    if (!file) {
      return NextResponse.json({ success: false, error: '请选择文件' }, { status: 400 });
    }

    // 文件类型校验（优先MIME，回退扩展名）
    let fileType: string | null = ALLOWED_MIME_TYPES[file.type] || null;
    if (!fileType && file.name) {
      fileType = getFileTypeByExtension(file.name);
    }
    if (!fileType) {
      return NextResponse.json({
        success: false,
        error: `不支持的文件格式: ${file.type || '未知'}(${file.name || ''})。支持: Word(.docx), PDF(.pdf), Markdown(.md)`,
      }, { status: 400 });
    }

    // 文件大小校验
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ success: false, error: '文件大小超过50MB限制' }, { status: 400 });
    }

    // 上传到 Supabase Storage（用修正后的MIME类型）
    const uploadResult = await uploadFile(file, {
      bucket: 'knowledge-files',
      folder: `knowledge/${fileType}`,
      maxSize: MAX_FILE_SIZE,
      contentType: CORRECT_MIME_TYPES[fileType] || file.type,
    });

    // 提取文本内容
    let extractedContent = '';
    try {
      extractedContent = await extractContent(file, fileType);
    } catch (extractError) {
      console.error('[Knowledge Upload] 内容提取失败:', extractError);
      // 提取失败不阻塞上传，内容留空
    }

    // 解析关联能力项
    let linkedCapabilities: string[] = [];
    if (linkedCapabilitiesRaw) {
      try {
        linkedCapabilities = JSON.parse(linkedCapabilitiesRaw);
      } catch {
        linkedCapabilities = [];
      }
    }

    // 创建文档记录
    const client = getSupabaseClient();
    const docTitle = title || file.name.replace(/\.[^.]+$/, '');
    const docType = extractedContent ? 'extracted' : 'file';

    const { data, error } = await client.from('knowledge_docs').insert({
      title: docTitle,
      doc_type: docType,
      content: extractedContent,
      file_storage_path: uploadResult.path,
      file_original_name: file.name,
      file_size: uploadResult.size,
      file_mime_type: CORRECT_MIME_TYPES[fileType] || file.type,
      linked_capabilities: linkedCapabilities,
      tags: [],
      security_level: securityLevel || 'internal',
      knowledge_category: (() => { const valid = ['methodology', 'case', 'standard', 'reference']; return valid.includes(knowledgeCategoryRaw || '') ? knowledgeCategoryRaw : 'reference'; })(),
      created_by: createdBy,
    }).select().single();

    if (error) throw new Error(`创建文档记录失败: ${error.message}`);

    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    return NextResponse.json({
      success: true,
      data: {
        ...data,
        file_download_url: uploadResult.signedUrl,
      },
    });
  } catch (error) {
    console.error('知识文档上传失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/**
 * 从上传文件中提取文本内容
 */
async function extractContent(file: File, fileType: string): Promise<string> {
  if (fileType === 'md' || fileType === 'txt') {
    // Markdown/纯文本直接读取
    return await file.text();
  }

  if (fileType === 'docx') {
    // Word: mammoth.js 提取 HTML → 简化转 Markdown
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await mammoth.convertToHtml({ buffer });
    return htmlToMarkdown(result.value);
  }

  if (fileType === 'pdf') {
    // PDF: pdf-parse 提取纯文本
    const pdfParse = (await import('pdf-parse')).default;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const result = await pdfParse(buffer);
    return result.text || '';
  }

  // doc格式不支持
  if (fileType === 'doc') {
    throw new Error('不支持旧版 .doc 格式，请转存为 .docx 后上传');
  }

  return '';
}

/**
 * 简化 HTML → Markdown 转换（mammoth输出的是基础HTML）
 */
function htmlToMarkdown(html: string): string {
  let md = html;
  // 标题
  md = md.replace(/<h1[^>]*>(.*?)<\/h1>/gi, '# $1\n\n');
  md = md.replace(/<h2[^>]*>(.*?)<\/h2>/gi, '## $1\n\n');
  md = md.replace(/<h3[^>]*>(.*?)<\/h3>/gi, '### $1\n\n');
  md = md.replace(/<h4[^>]*>(.*?)<\/h4>/gi, '#### $1\n\n');
  md = md.replace(/<h5[^>]*>(.*?)<\/h5>/gi, '##### $1\n\n');
  // 列表
  md = md.replace(/<li[^>]*>(.*?)<\/li>/gi, '- $1\n');
  md = md.replace(/<\/?[uo]l[^>]*>/gi, '\n');
  // 段落
  md = md.replace(/<p[^>]*>(.*?)<\/p>/gi, '$1\n\n');
  // 加粗/斜体
  md = md.replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**');
  md = md.replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*');
  // 换行
  md = md.replace(/<br\s*\/?>/gi, '\n');
  // 清除剩余标签
  md = md.replace(/<[^>]+>/g, '');
  // 清除多余空行
  md = md.replace(/\n{3,}/g, '\n\n');
  return md.trim();
}
