import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export const dynamic = 'force-dynamic';

/** 数据库表导出配置 */
const DB_TABLES = [
  'interview_records',
  'interview_questions',
  'interview_audios',
  'capability_descriptions',
  'knowledge_docs',
  'vendors',
  'experts',
  'users',
  'audit_logs',
  'generated_reports',
] as const;

const BACKUP_BUCKET = 'system-backups';
const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MIN_BACKUPS = 1; // 至少保留1份

/**
 * 自动备份 API（方案B：访问触发）
 * 在 dashboard 请求中检查上次备份时间，超过24小时则异步触发
 * 鉴权：内部调用，不检查用户权限（由触发方控制调用时机）
 */
export async function POST() {
  try {
    const client = getSupabaseClient();

    // 1. 确保 bucket 存在
    const { error: bucketError } = await client.storage.createBucket(BACKUP_BUCKET, {
      public: false,
      fileSizeLimit: '100MB',
    });
    if (bucketError && !bucketError.message.includes('already exists')) {
      console.warn('[AutoBackup] 创建 bucket 失败:', bucketError.message);
    }

    // 2. 检查上次备份时间
    const { data: existingFiles } = await client.storage
      .from(BACKUP_BUCKET)
      .list('', { limit: 50, sortBy: { column: 'created_at', order: 'desc' } });

    const backups = (existingFiles || []).filter(f => f.name?.endsWith('.json'));
    if (backups.length > 0) {
      const latest = backups[0];
      const createdTime = new Date(latest.created_at || Date.now()).getTime();
      if (Date.now() - createdTime < BACKUP_INTERVAL_MS) {
        return NextResponse.json({ success: true, skipped: true, message: '备份间隔未到，跳过' });
      }
    }

    // 3. 导出数据库表
    const dbData: Record<string, unknown[]> = {};
    for (const table of DB_TABLES) {
      const { data, error } = await client.from(table).select('*');
      if (error) {
        console.warn(`[AutoBackup] 导出表 ${table} 失败:`, error.message);
        dbData[table] = [];
      } else {
        dbData[table] = data || [];
      }
    }

    // 4. 构建备份 JSON
    const manifest = {
      version: '1.12.4',
      timestamp: new Date().toISOString(),
      tables: Object.fromEntries(
        DB_TABLES.map(t => [t, (dbData[t] as unknown[])?.length ?? 0])
      ),
      environment: process.env.COZE_PROJECT_ENV || 'unknown',
      type: 'auto',
    };

    const backupContent = JSON.stringify({ manifest, data: dbData }, null, 2);
    const backupBuffer = Buffer.from(backupContent, 'utf-8');

    // 5. 上传到 Storage
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
    const filename = `backup_${timestamp}.json`;

    const { error: uploadError } = await client.storage
      .from(BACKUP_BUCKET)
      .upload(filename, backupBuffer, {
        contentType: 'application/json',
      });

    if (uploadError) {
      console.error('[AutoBackup] 上传失败:', uploadError.message);
      return NextResponse.json({ success: false, error: uploadError.message }, { status: 500 });
    }

    console.info(`[AutoBackup] 备份完成: ${filename}, 大小: ${(backupBuffer.length / 1024).toFixed(1)}KB`);

    // 6. 清理旧备份（至少保留 MIN_BACKUPS 份）
    const { data: allBackups } = await client.storage
      .from(BACKUP_BUCKET)
      .list('', { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });

    if (allBackups && allBackups.length > MIN_BACKUPS) {
      const toDelete = allBackups
        .filter(f => f.name?.endsWith('.json'))
        .slice(0, allBackups.length - MIN_BACKUPS);

      for (const file of toDelete) {
        if (file.name) {
          await client.storage.from(BACKUP_BUCKET).remove([file.name]);
        }
      }
      if (toDelete.length > 0) {
        console.info(`[AutoBackup] 清理旧备份 ${toDelete.length} 份，保留最近 ${MIN_BACKUPS} 份`);
      }
    }

    return NextResponse.json({ success: true, filename, size: backupBuffer.length });
  } catch (err) {
    console.error('[AutoBackup] 备份失败:', err);
    return NextResponse.json({ success: false, error: '自动备份失败' }, { status: 500 });
  }
}
