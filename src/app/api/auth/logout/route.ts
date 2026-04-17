import { NextRequest, NextResponse } from 'next/server';
import { getCookieOptions } from '@/lib/auth';

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ success: true });
  // 通过设置 maxAge=0 来清除 cookie，需要保持与登录时一致的 Secure/SameSite 设置
  const opts = getCookieOptions(request);
  response.cookies.set('app-auth-token', '', { ...opts, maxAge: 0 });
  return response;
}
