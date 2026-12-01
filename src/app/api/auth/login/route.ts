import { NextRequest, NextResponse } from 'next/server';
import {
  verifyPassword,
  verifyPersonalPassword,
  generateAuthToken,
  isIpLocked,
  recordFailedAttempt,
  clearFailedAttempts,
} from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';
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
      .select('username, display_name, role, password_hash, must_change_password')
      .eq('username', username)
      .single();

    if (userError || !user) {
      recordFailedAttempt(ip);
      return NextResponse.json({ success: false, error: '用户名未登记' }, { status: 401 });
    }

    // 密码验证：优先个人密码，回退全局密码
    // 角色来源：始终以数据库登记的 role 为准（全局密码只用于校验密码本身，
    // 不再决定登录角色），保证 admin / manager / viewer 三级权限与库中登记一致
    let role: 'admin' | 'viewer' | 'manager' | null = null;
    if (user.password_hash) {
      // 个人密码验证，角色取自数据库
      const ok = await verifyPersonalPassword(password, user.password_hash);
      if (ok) role = user.role as 'admin' | 'viewer' | 'manager';
    } else {
      // 无个人密码：校验全局密码（APP_PASSWORD / VIEWER_PASSWORD），
      // 校验通过后按库中登记的 role 授权
      const globalRole = verifyPassword(password);
      if (globalRole) {
        const registered = user.role as 'admin' | 'viewer' | 'manager';
        role = registered === 'admin' || registered === 'manager' || registered === 'viewer'
          ? registered
          : globalRole;
      }
    }

    if (!role) {
      recordFailedAttempt(ip);
      return NextResponse.json({ success: false, error: '密码错误' }, { status: 401 });
    }

    // 登录成功：返回 token + role + username
    clearFailedAttempts(ip);
    const token = await generateAuthToken(username, role);

    // 审计日志
    auditLog({ action: 'update', resource: 'auth_login', resource_id: username, username, role, ip, detail: { action: 'login' } });

    return NextResponse.json({
      success: true,
      token,
      role,
      username: user.username,
      displayName: user.display_name || user.username,
      mustChangePassword: user.must_change_password === true,
    });
  } catch (err) {
    console.error('[Auth] 登录异常:', err);
    return NextResponse.json({ success: false, error: '登录失败，请重试' }, { status: 500 });
  }
}
