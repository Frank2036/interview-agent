// 简单密码认证工具（支持管理员和管理者两种角色）
// 使用 Web Crypto API（兼容 Edge Runtime 和 Node.js）

export type UserRole = 'admin' | 'viewer';

const isProd = process.env.COZE_PROJECT_ENV === 'PROD';

// 从环境变量读取密码和密钥
// 生产环境：必须通过环境变量设置，否则拒绝启动
// 开发环境：使用内置默认值便于开发
const APP_PASSWORD = process.env.APP_PASSWORD || (isProd ? undefined : 'Havearest20240801');
const VIEWER_PASSWORD = process.env.VIEWER_PASSWORD || (isProd ? undefined : 'readonly201501');
const SECRET_KEY = process.env.APP_SECRET || (isProd ? undefined : 'cfbabbd37b7a7e15b8b1bcf32b33bbd154ef81bcc0dd5d4dd07ea02f26df10df');

// 生产环境启动校验：缺失关键配置则拒绝启动
if (isProd && (!APP_PASSWORD || !VIEWER_PASSWORD || !SECRET_KEY)) {
  const missing: string[] = [];
  if (!APP_PASSWORD) missing.push('APP_PASSWORD');
  if (!VIEWER_PASSWORD) missing.push('VIEWER_PASSWORD');
  if (!SECRET_KEY) missing.push('APP_SECRET');
  console.error(`[FATAL] 生产环境缺少必要环境变量: ${missing.join(', ')}，服务拒绝启动`);
  // 不抛出异常阻止构建，但在运行时首次使用时检查
}

async function hmacSign(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(SECRET_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

// 生成签名 token（包含 role 信息）
export async function generateAuthToken(role: UserRole = 'admin'): Promise<string> {
  const timestamp = Date.now().toString();
  const payload = `${timestamp}:${role}`;
  const signature = await hmacSign(payload);
  return `${timestamp}:${role}.${signature}`;
}

// 验证 token 有效性，返回 role 或 null
export async function verifyAuthToken(token: string): Promise<UserRole | null> {
  try {
    const dotIndex = token.indexOf('.');
    if (dotIndex === -1) return null;
    const beforeDot = token.substring(0, dotIndex);
    const signature = token.substring(dotIndex + 1);

    // 兼容旧格式 token（timestamp.signature，不含 role）
    let payload: string;
    let role: UserRole = 'admin'; // 旧 token 默认 admin
    const colonIndex = beforeDot.lastIndexOf(':');
    if (colonIndex !== -1) {
      const extractedRole = beforeDot.substring(colonIndex + 1);
      if (extractedRole === 'admin' || extractedRole === 'viewer') {
        role = extractedRole as UserRole;
        payload = beforeDot;
      } else {
        // 旧格式：整个 beforeDot 是 timestamp
        payload = beforeDot;
      }
    } else {
      // 旧格式：无冒号
      payload = beforeDot;
    }

    // 检查 token 是否过期（7天）
    const timestampStr = payload.substring(0, colonIndex !== -1 ? colonIndex : payload.length);
    const tokenAge = Date.now() - parseInt(timestampStr, 10);
    if (isNaN(tokenAge) || tokenAge > 7 * 24 * 60 * 60 * 1000) return null;

    const expected = await hmacSign(payload);
    // 恒定时间比较防时序攻击
    if (signature.length !== expected.length) return null;
    let result = 0;
    for (let i = 0; i < signature.length; i++) {
      result |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return result === 0 ? role : null;
  } catch {
    return null;
  }
}

// 验证密码，返回对应的 role 或 null
export function verifyPassword(password: string): UserRole | null {
  if (!APP_PASSWORD || !SECRET_KEY) {
    throw new Error('生产环境缺少必要环境变量 APP_PASSWORD / APP_SECRET，服务不可用');
  }
  // 优先检查管理员密码
  if (password.length === APP_PASSWORD.length) {
    let result = 0;
    for (let i = 0; i < password.length; i++) {
      result |= password.charCodeAt(i) ^ APP_PASSWORD.charCodeAt(i);
    }
    if (result === 0) return 'admin';
  }
  // 检查管理者密码（需配置 VIEWER_PASSWORD 才生效）
  if (VIEWER_PASSWORD && password.length === VIEWER_PASSWORD.length) {
    let result = 0;
    for (let i = 0; i < password.length; i++) {
      result |= password.charCodeAt(i) ^ VIEWER_PASSWORD.charCodeAt(i);
    }
    if (result === 0) return 'viewer';
  }
  return null;
}

/**
 * 从请求中提取 token 并验证角色权限
 * @param request - Next.js Request 对象
 * @param requiredRole - 需要的最低角色（'admin' 表示仅管理员）
 * @returns 验证后的 role，或 null 表示未授权/权限不足
 */
export async function verifyRequestRole(
  request: Request,
  requiredRole: UserRole = 'viewer'
): Promise<UserRole | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7);
  const role = await verifyAuthToken(token);
  if (!role) return null;
  if (requiredRole === 'admin' && role !== 'admin') return null;
  return role;
}

/**
 * 验证请求是否具有管理员权限，用于 API 路由保护
 * @returns null 表示已授权，NextResponse 表示权限不足（可直接返回）
 */
export async function requireAdminRole(request: Request): Promise<Response | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const token = authHeader.substring(7);
  const role = await verifyAuthToken(token);
  if (!role) {
    return new Response(JSON.stringify({ error: '认证无效或已过期' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (role !== 'admin') {
    return new Response(JSON.stringify({ error: '权限不足，需要管理员权限' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}

/**
 * 验证请求是否已登录（不限角色），用于只读 API 保护
 * @returns [role, null] 表示已授权，[null, Response] 表示未登录（可直接返回）
 */
export async function requireAuth(request: Request): Promise<[UserRole, null] | [null, Response]> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return [null, new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })];
  }
  const token = authHeader.substring(7);
  const role = await verifyAuthToken(token);
  if (!role) {
    return [null, new Response(JSON.stringify({ error: '认证无效或已过期' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })];
  }
  return [role, null];
}

// === 防暴力破解：内存中的失败计数 ===

interface FailedAttempt {
  count: number;
  lockedUntil: number;
}

const failedAttempts = new Map<string, FailedAttempt>();

const MAX_ATTEMPTS = 5;
const LOCK_DURATION = 15 * 60 * 1000; // 15 分钟

export function isIpLocked(ip: string): { locked: boolean; remainingMs: number } {
  const attempt = failedAttempts.get(ip);
  if (!attempt) return { locked: false, remainingMs: 0 };

  if (attempt.lockedUntil > Date.now()) {
    return { locked: true, remainingMs: attempt.lockedUntil - Date.now() };
  }

  failedAttempts.delete(ip);
  return { locked: false, remainingMs: 0 };
}

export function recordFailedAttempt(ip: string): void {
  const attempt = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 };

  attempt.count += 1;
  if (attempt.count >= MAX_ATTEMPTS) {
    attempt.lockedUntil = Date.now() + LOCK_DURATION;
    attempt.count = 0;
  }

  failedAttempts.set(ip, attempt);
}

export function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

// localStorage token 管理常量
// 注意：此常量仅供前端使用，单独导出避免影响 Fast Refresh
export const AUTH_TOKEN_KEY = 'interview_auth_token';
