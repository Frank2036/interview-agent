import { NextRequest, NextResponse } from 'next/server';

/**
 * 获取 Supabase Storage 上传凭证
 * 前端拿到凭证后可直接上传到 Supabase Storage，绕过 Next.js 代理层的 body size 限制
 */
export async function GET(request: NextRequest) {
  // 认证检查
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) {
    return NextResponse.json({ error: '未登录', code: 'UNAUTHORIZED' }, { status: 401 });
  }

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
