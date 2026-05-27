import { NextRequest, NextResponse } from 'next/server';
import {
  verifyPassword,
  generateAuthToken,
  isIpLocked,
  recordFailedAttempt,
  clearFailedAttempts,
} from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json();
    if (!username || !password) {
      return NextResponse.json({ success: false, error: '请输入用户名和密码' }, { status: 400 });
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

    // 验证用户名是否已登记
    const supabase = getSupabaseClient();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('username, display_name, role')
      .eq('username', username)
      .single();

    if (userError || !user) {
      recordFailedAttempt(ip);
      return NextResponse.json({ success: false, error: '用户名未登记' }, { status: 401 });
    }

    // 验证密码，返回角色（以密码为准）
    const role = verifyPassword(password);
    if (!role) {
      recordFailedAttempt(ip);
      return NextResponse.json({ success: false, error: '密码错误' }, { status: 401 });
    }

    // 登录成功：返回 token + role + username
    clearFailedAttempts(ip);
    const token = await generateAuthToken(username, role);

    return NextResponse.json({
      success: true,
      token,
      role,
      username: user.username,
      displayName: user.display_name || user.username,
    });
  } catch (err) {
    console.error('[Auth] 登录异常:', err);
    return NextResponse.json({ success: false, error: '登录失败，请重试' }, { status: 500 });
  }
}
