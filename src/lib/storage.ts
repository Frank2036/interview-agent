import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * 文件上传服务
 * 统一封装 Supabase Storage 的上传、下载、签名URL功能
 */

/** 上传结果 */
export interface UploadResult {
  path: string;          // Storage 中的路径
  signedUrl: string | null;  // 签名下载URL（1小时有效）
  fileName: string;      // 原始文件名
  size: number;          // 文件大小（bytes）
}

/** 上传选项 */
export interface UploadOptions {
  bucket: string;        // Storage bucket 名称
  folder: string;        // 文件夹路径（如 'audios/xxx'、'knowledge/xxx'）
  allowedTypes?: string[]; // 允许的 MIME 类型（空=不限）
  maxSize?: number;      // 最大文件大小（默认 100MB）
  contentType?: string;  // 覆盖 Content-Type
}

const DEFAULT_MAX_SIZE = 100 * 1024 * 1024; // 100MB

/**
 * 上传文件到 Supabase Storage
 */
export async function uploadFile(
  file: File,
  options: UploadOptions
): Promise<UploadResult> {
  const { bucket, folder, allowedTypes, maxSize = DEFAULT_MAX_SIZE, contentType } = options;

  // 文件大小校验
  if (file.size > maxSize) {
    throw new Error(`文件大小超过限制（${(maxSize / 1024 / 1024).toFixed(0)}MB）`);
  }

  // 文件类型校验
  if (allowedTypes && allowedTypes.length > 0 && file.type) {
    const isAllowed = allowedTypes.some(t =>
      t === file.type || (t.endsWith('/*') && file.type.startsWith(t.replace('/*', '/')))
    );
    if (!isAllowed) {
      throw new Error(`不支持的文件格式: ${file.type}`);
    }
  }

  const client = getSupabaseClient();

  // 生成唯一文件名
  const fileExt = file.name.split('.').pop() || 'bin';
  const safeExt = fileExt.replace(/[^a-zA-Z0-9]/g, '').substring(0, 8);
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  const storageName = `${timestamp}_${randomSuffix}.${safeExt}`;
  const storagePath = `${folder}/${storageName}`;

  // 读取文件
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  // 上传
  const { error: uploadError } = await client.storage
    .from(bucket)
    .upload(storagePath, buffer, {
      contentType: contentType || file.type || 'application/octet-stream',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`上传文件失败: ${uploadError.message}`);
  }

  // 生成签名URL
  const { data: signData, error: signError } = await client.storage
    .from(bucket)
    .createSignedUrl(storagePath, 3600);

  if (signError) {
    console.error('[Storage] 生成签名URL失败:', signError.message);
  }

  return {
    path: storagePath,
    signedUrl: signData?.signedUrl || null,
    fileName: file.name,
    size: file.size,
  };
}

/**
 * 获取文件的签名下载URL
 */
export async function getSignedUrl(
  bucket: string,
  path: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const client = getSupabaseClient();
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);

  if (error) {
    console.error('[Storage] 获取签名URL失败:', error.message);
    return null;
  }

  return data?.signedUrl || null;
}

/**
 * 删除文件
 */
export async function deleteFile(
  bucket: string,
  path: string
): Promise<boolean> {
  const client = getSupabaseClient();
  const { error } = await client.storage
    .from(bucket)
    .remove([path]);

  if (error) {
    console.error('[Storage] 删除文件失败:', error.message);
    return false;
  }

  return true;
}

/**
 * 列出文件夹中的文件
 */
export async function listFiles(
  bucket: string,
  folder: string
): Promise<Array<{ name: string; id: string; updated_at: string; metadata: Record<string, unknown> }>> {
  const client = getSupabaseClient();
  const { data, error } = await client.storage
    .from(bucket)
    .list(folder);

  if (error) {
    console.error('[Storage] 列出文件失败:', error.message);
    return [];
  }

  return (data || []).filter((f: { id: string }) => !f.id.endsWith('/'));
}
