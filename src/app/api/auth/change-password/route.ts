import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hashPersonalPassword, verifyPassword, verifyPersonalPassword } from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function POST(request: NextRequest) {
  try {
    const auth = await getRequestUser(request);
    if (!auth) {
      return NextResponse.json({ success: false, error: '未登录' }, { status: 401 });
    }

    const { oldPassword, newPassword } = await request.json();
    if (!oldPassword || !newPassword) {
      return NextResponse.json({ success: false, error: '请输入旧密码和新密码' }, { status: 400 });
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ success: false, error: '新密码至少6位' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // 查询当前用户的密码哈希
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('username, password_hash')
      .eq('username', auth.username)
      .single();

    if (userError || !user) {
      return NextResponse.json({ success: false, error: '用户不存在' }, { status: 404 });
    }

    // 校验旧密码
    // - 已有个人密码：走个人密码校验
    // - 未设置个人密码（首次登录，password_hash 为空）：允许用全局密码
    //   （APP_PASSWORD / VIEWER_PASSWORD）作为旧密码完成首次改密
    let ok: boolean;
    if (!user.password_hash) {
      ok = verifyPassword(oldPassword) !== null;
    } else {
      ok = await verifyPersonalPassword(oldPassword, user.password_hash);
    }
    if (!ok) {
      return NextResponse.json({ success: false, error: '旧密码错误' }, { status: 401 });
    }

    // 生成新密码哈希
    const newHash = await hashPersonalPassword(newPassword);

    const { error: updateError } = await supabase
      .from('users')
      .update({ password_hash: newHash, must_change_password: false })
      .eq('username', auth.username);

    if (updateError) {
      console.error('[Auth] 修改密码失败:', updateError.message);
      return NextResponse.json({ success: false, error: '修改密码失败' }, { status: 500 });
    }

    // 审计日志
    auditLog({ action: 'update', resource: 'auth_password', resource_id: auth.username, username: auth.username, role: auth.role, ip: getClientIp(request) });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Auth] 修改密码异常:', err);
    return NextResponse.json({ success: false, error: '修改密码失败，请重试' }, { status: 500 });
  }
}
