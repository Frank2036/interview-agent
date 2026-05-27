import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRole } from '@/lib/auth';

/**
 * 获取 Supabase Storage 上传凭证
 * 前端拿到凭证后可直接上传到 Supabase Storage，绕过 Next.js 代理层的 body size 限制
 */
export async function GET(request: Request) {
  // 仅管理员可获取上传凭证
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;

  const url = process.env.COZE_SUPABASE_URL;
  const anonKey = process.env.COZE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    console.error('[Storage] 缺少 Supabase 环境变量');
    return NextResponse.json({ error: '存储服务未配置' }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    data: {
      url,
      anonKey,
      bucket: 'interview-audios',
    },
  });
}
