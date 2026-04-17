import { NextRequest, NextResponse } from 'next/server';
import {
  verifyPassword,
  generateAuthToken,
  isIpLocked,
  recordFailedAttempt,
  clearFailedAttempts,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { password } = await request.json();
    if (!password) {
      return NextResponse.json({ success: false, error: '请输入密码' }, { status: 400 });
    }

    // 获取客户端 IP
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      || request.headers.get('x-real-ip')
      || 'unknown';

    // 检查是否被锁定
    const { locked, remainingMs } = isIpLocked(ip);
    if (locked) {
      const remainingMin = Math.ceil(remainingMs / 60000);
      return NextResponse.json(
        { success: false, error: `尝试次数过多，请${remainingMin}分钟后再试` },
        { status: 429 },
      );
    }

    // 验证密码
    if (!verifyPassword(password)) {
      recordFailedAttempt(ip);
      return NextResponse.json({ success: false, error: '密码错误' }, { status: 401 });
    }

    // 登录成功
    clearFailedAttempts(ip);
    const token = await generateAuthToken();

    // 判断是否通过 HTTPS 访问（代理环境中 NODE_ENV 可能是 development，但实际是 HTTPS）
    const isSecure = request.headers.get('x-forwarded-proto') === 'https'
      || request.nextUrl.protocol === 'https:'
      || process.env.NODE_ENV === 'production';

    const response = NextResponse.json({ success: true });
    response.cookies.set('app-auth-token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: isSecure ? 'none' : 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 天
    });

    return response;
  } catch (err) {
    console.error('[Auth] 登录异常:', err);
    return NextResponse.json({ success: false, error: '登录失败，请重试' }, { status: 500 });
  }
}
