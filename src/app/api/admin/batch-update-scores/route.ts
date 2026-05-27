import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { requireAdminRole } from '@/lib/auth';

/**
 * POST /api/admin/batch-update-scores
 *
 * 批量重新生成所有已完成访谈的打分表（SSE流式返回进度）
 * 内部逐条调用 update-score 逻辑，复用已有的 LLM 生成流程
 */
export const maxDuration = 600;

function sseData(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request: NextRequest) {
  // 鉴权：验证管理员权限
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  const client = getSupabaseClient();

  // 获取所有已完成访谈记录
  const { data: records, error: recordsError } = await client
    .from('interview_records')
    .select('id, employee_name, status')
    .eq('status', 'completed')
    .order('created_at', { ascending: true });

  if (recordsError) {
    return new Response(JSON.stringify({ error: `查询失败: ${recordsError.message}` }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!records || records.length === 0) {
    return new Response(JSON.stringify({ error: '没有已完成的访谈记录' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  let controllerClosed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const safeEnqueue = (data: Uint8Array) => {
        if (!controllerClosed) {
          try { controller.enqueue(data); } catch { controllerClosed = true; }
        }
      };
      const safeClose = () => {
        if (!controllerClosed) {
          try { controller.close(); } catch { /* already closed */ }
          controllerClosed = true;
        }
      };

      let successCount = 0;
      let failCount = 0;

      safeEnqueue(encoder.encode(sseData({
        type: 'progress',
        message: `共 ${records.length} 条记录需要更新`,
        total: records.length,
        completed: 0,
      })));

      for (let i = 0; i < records.length; i++) {
        const record = records[i];
        const recordId = record.id;
        const empName = record.employee_name;

        safeEnqueue(encoder.encode(sseData({
          type: 'progress',
          message: `[${i + 1}/${records.length}] 正在更新 ${empName} 的打分表...`,
          total: records.length,
          completed: i,
          current: empName,
        })));

        try {
          // 调用内部的 update-score 接口
          const baseUrl = process.env.DEPLOY_RUN_PORT
            ? `http://localhost:${process.env.DEPLOY_RUN_PORT}`
            : 'http://localhost:5000';

          const token = request.headers.get('authorization')?.replace('Bearer ', '') || '';

          const res = await fetch(`${baseUrl}/api/generate/update-score`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ recordId }),
          });

          if (!res.ok) {
            const errText = await res.text();
            console.error(`[BatchUpdate] ${empName} 失败: ${res.status} ${errText}`);
            failCount++;
            safeEnqueue(encoder.encode(sseData({
              type: 'item_result',
              employee: empName,
              success: false,
              error: `HTTP ${res.status}`,
            })));
          } else {
            // 等待 SSE 流完成（消费完整个流）
            const reader = res.body?.getReader();
            if (reader) {
              let done = false;
              while (!done) {
                const result = await reader.read();
                if (result.done) {
                  done = true;
                }
              }
            }
            successCount++;
            safeEnqueue(encoder.encode(sseData({
              type: 'item_result',
              employee: empName,
              success: true,
            })));
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          console.error(`[BatchUpdate] ${empName} 异常: ${errMsg}`);
          failCount++;
          safeEnqueue(encoder.encode(sseData({
            type: 'item_result',
            employee: empName,
            success: false,
            error: errMsg,
          })));
        }
      }

      // 清除仪表盘缓存
      clearCache(CACHE_KEYS.DASHBOARD);

      safeEnqueue(encoder.encode(sseData({
        type: 'complete',
        message: `批量更新完成！成功 ${successCount} 条，失败 ${failCount} 条`,
        total: records.length,
        successCount,
        failCount,
      })));

      safeClose();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
