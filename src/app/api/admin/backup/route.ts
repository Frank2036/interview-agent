import { NextRequest, NextResponse } from 'next/server';
import archiver from 'archiver';
import { PassThrough } from 'stream';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export const dynamic = 'force-dynamic';

/** 数据库表导出配置 */
const DB_TABLES = [
  { table: 'interview_records', file: 'interview_records.json' },
  { table: 'interview_questions', file: 'interview_questions.json' },
  { table: 'interview_audios', file: 'interview_audios.json' },
  { table: 'capability_descriptions', file: 'capability_descriptions.json' },
  { table: 'knowledge_docs', file: 'knowledge_docs.json' },
  { table: 'vendors', file: 'vendors.json' },
] as const;

/** Storage bucket 导出配置 */
const STORAGE_BUCKETS = ['interview-audios', 'knowledge-files'] as const;

export async function POST(request: NextRequest) {
  // 鉴权：验证 token
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) {
    return NextResponse.json({ error: '需要认证' }, { status: 401 });
  }

  try {
    const client = getSupabaseClient();

    // 1. 导出数据库表
    const dbData: Record<string, unknown[]> = {};
    for (const { table, file } of DB_TABLES) {
      const { data, error } = await client.from(table).select('*');
      if (error) {
        console.warn(`[Backup] 导出表 ${table} 失败:`, error.message);
        dbData[file] = [];
      } else {
        dbData[file] = data || [];
      }
    }

    // 2. 收集 Storage 文件列表
    const storageFiles: Array<{ bucket: string; path: string }> = [];
    for (const bucket of STORAGE_BUCKETS) {
      const folders = await listAllFolders(client, bucket);
      for (const folder of folders) {
        const files = await listFilesInFolder(client, bucket, folder);
        for (const file of files) {
          storageFiles.push({ bucket, path: `${folder}/${file.name}` });
        }
      }
      // 也列出根目录文件
      const rootFiles = await listFilesInFolder(client, bucket, '');
      for (const file of rootFiles) {
        storageFiles.push({ bucket, path: file.name });
      }
    }

    // 3. 构建备份元信息
    const manifest = {
      version: '1.7.0',
      timestamp: new Date().toISOString(),
      tables: Object.fromEntries(
        DB_TABLES.map(({ file }) => [file.replace('.json', ''), (dbData[file] as unknown[])?.length ?? 0])
      ),
      storageFiles: storageFiles.length,
      environment: process.env.COZE_PROJECT_ENV || 'unknown',
    };

    // 4. 创建 ZIP 流
    const archive = archiver('zip', { zlib: { level: 6 } });
    const passThrough = new PassThrough();
    archive.pipe(passThrough);

    // 添加 manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    // 添加数据库导出
    for (const [file, data] of Object.entries(dbData)) {
      archive.append(JSON.stringify(data, null, 2), { name: `db/${file}` });
    }

    // 添加 Storage 文件
    let storageErrors = 0;
    for (const { bucket, path } of storageFiles) {
      try {
        const { data: fileData, error: downloadError } = await client.storage
          .from(bucket)
          .download(path);

        if (downloadError || !fileData) {
          console.warn(`[Backup] 下载 Storage 文件失败: ${bucket}/${path}`, downloadError?.message);
          storageErrors++;
          continue;
        }

        const buffer = Buffer.from(await fileData.arrayBuffer());
        archive.append(buffer, { name: `storage/${bucket}/${path}` });
      } catch (err) {
        console.warn(`[Backup] 下载 Storage 文件异常: ${bucket}/${path}`, err);
        storageErrors++;
      }
    }

    // 添加备份日志
    const backupLog = {
      ...manifest,
      storageErrors,
      completedAt: new Date().toISOString(),
    };
    archive.append(JSON.stringify(backupLog, null, 2), { name: 'backup_log.json' });

    // 完成 archiver
    await archive.finalize();

    // 5. 转换为 ReadableStream 返回
    const stream = new ReadableStream({
      start(controller) {
        passThrough.on('data', (chunk: Buffer) => {
          controller.enqueue(new Uint8Array(chunk));
        });
        passThrough.on('end', () => {
          controller.close();
        });
        passThrough.on('error', (err: Error) => {
          controller.error(err);
        });
      },
    });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const filename = `backup_${timestamp}.zip`;

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : '备份失败';
    console.error('[Backup] 备份失败:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** 递归列出 bucket 下所有文件夹（一级深度） */
async function listAllFolders(
  client: ReturnType<typeof getSupabaseClient>,
  bucket: string
): Promise<string[]> {
  const { data, error } = await client.storage.from(bucket).list('', {
    limit: 100,
    sortBy: { column: 'name', order: 'asc' },
  });

  if (error || !data) return [];

  // 过滤出文件夹（id 以 / 结尾或包含 /. 占位符）
  return data
    .filter((item: { id?: string; name?: string }) => item.id && typeof item.id === 'string' && item.id.endsWith('/.'))
    .map((item: { id?: string; name?: string }) => item.name as string);
}

/** 列出文件夹中的文件 */
async function listFilesInFolder(
  client: ReturnType<typeof getSupabaseClient>,
  bucket: string,
  folder: string
): Promise<Array<{ name: string }>> {
  const { data, error } = await client.storage.from(bucket).list(folder, {
    limit: 1000,
    sortBy: { column: 'name', order: 'asc' },
  });

  if (error || !data) return [];

  // 只返回文件，不返回子文件夹
  return data.filter((item: { id?: string }) => item.id && typeof item.id === 'string' && !item.id.endsWith('/.'));
}
