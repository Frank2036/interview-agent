// 密码认证工具（支持管理员和只读两种角色，含用户名登记）
// 使用 Web Crypto API（兼容 Edge Runtime 和 Node.js）

export type UserRole = 'admin' | 'viewer' | 'manager';

export interface AuthInfo {
  username: string;
  role: UserRole;
}

const isProd = process.env.COZE_PROJECT_ENV === 'PROD';

// 从环境变量读取密码和密钥
// 生产环境：优先使用环境变量，未配置则回退到默认值并输出警告
// 开发环境：使用内置默认值便于开发
const APP_PASSWORD = process.env.APP_PASSWORD || 'Havearest20240801';
const VIEWER_PASSWORD = process.env.VIEWER_PASSWORD || 'readonly201501';
const SECRET_KEY = process.env.APP_SECRET || 'cfbabbd37b7a7e15b8b1bcf32b33bbd154ef81bcc0dd5d4dd07ea02f26df10df';

// 生产环境安全提醒：未配置环境变量时使用默认值（不安全）
if (isProd) {
  const usingDefault: string[] = [];
  if (!process.env.APP_PASSWORD) usingDefault.push('APP_PASSWORD');
  if (!process.env.VIEWER_PASSWORD) usingDefault.push('VIEWER_PASSWORD');
  if (!process.env.APP_SECRET) usingDefault.push('APP_SECRET');
  if (usingDefault.length > 0) {
    console.warn(`[WARN] 生产环境使用默认值: ${usingDefault.join(', ')}，建议通过环境变量设置以提升安全性`);
  }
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

// 生成签名 token（包含 username 和 role）
// username 用 encodeURIComponent 编码，确保中文等非 ASCII 字符在 HTTP header 中安全传输
export async function generateAuthToken(username: string, role: UserRole = 'admin'): Promise<string> {
  const timestamp = Date.now().toString();
  const encodedUsername = encodeURIComponent(username);
  const payload = `${timestamp}:${encodedUsername}.${role}`;
  const signature = await hmacSign(payload);
  return `${payload}.${signature}`;
}

// 验证 token 有效性，返回 AuthInfo 或 null
export async function verifyAuthToken(token: string): Promise<AuthInfo | null> {
  try {
    // Token 格式: timestamp:username.role.signature
    // 签名覆盖: timestamp:username.role
    const lastDotIndex = token.lastIndexOf('.');
    if (lastDotIndex === -1) return null;
    const payload = token.substring(0, lastDotIndex);
    const signature = token.substring(lastDotIndex + 1);

    // payload 格式: timestamp:username.role
    // 找到第一个冒号（分隔 timestamp 和其余部分）
    const firstColon = payload.indexOf(':');
    if (firstColon === -1) return null;
    const timestampStr = payload.substring(0, firstColon);
    const rest = payload.substring(firstColon + 1); // username.role

    // 从 rest 中提取 username 和 role
    // username 可能包含非 . 字符，role 是最后一个 . 后面的部分
    const lastDotInRest = rest.lastIndexOf('.');
    if (lastDotInRest === -1) return null;
    const encodedUsername = rest.substring(0, lastDotInRest);
    const roleStr = rest.substring(lastDotInRest + 1);

    if (!encodedUsername || (roleStr !== 'admin' && roleStr !== 'viewer' && roleStr !== 'manager')) return null;
    const role = roleStr as UserRole;
    const username = decodeURIComponent(encodedUsername);

    // 检查 token 是否过期（7天）
    const tokenAge = Date.now() - parseInt(timestampStr, 10);
    if (isNaN(tokenAge) || tokenAge > 7 * 24 * 60 * 60 * 1000) return null;

    // 验证签名
    const expected = await hmacSign(payload);
    if (signature.length !== expected.length) return null;
    let result = 0;
    for (let i = 0; i < signature.length; i++) {
      result |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return result === 0 ? { username, role } : null;
  } catch {
    return null;
  }
}

// 验证密码，返回对应的 role 或 null
export function verifyPassword(password: string): UserRole | null {
  if (!APP_PASSWORD || !SECRET_KEY) {
    console.error('[Auth] APP_PASSWORD 或 APP_SECRET 未正确初始化');
    return null;
  }
  // 优先检查管理员密码
  if (password.length === APP_PASSWORD.length) {
    let result = 0;
    for (let i = 0; i < password.length; i++) {
      result |= password.charCodeAt(i) ^ APP_PASSWORD.charCodeAt(i);
    }
    if (result === 0) return 'admin';
  }
  // 检查只读密码
  if (VIEWER_PASSWORD && password.length === VIEWER_PASSWORD.length) {
    let result = 0;
    for (let i = 0; i < password.length; i++) {
      result |= password.charCodeAt(i) ^ VIEWER_PASSWORD.charCodeAt(i);
    }
    if (result === 0) return 'viewer';
  }
  return null;
}

// === 个人密码体系（SHA-256 + salt）===

/**
 * 对个人密码进行哈希（salt:hash 格式）
 */
export async function hashPersonalPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
  const hash = await sha256Hex(salt + password);
  return `${salt}:${hash}`;
}

/**
 * 验证个人密码
 */
export async function verifyPersonalPassword(password: string, storedHash: string): Promise<boolean> {
  const colonIndex = storedHash.indexOf(':');
  if (colonIndex === -1) return false;
  const salt = storedHash.substring(0, colonIndex);
  const expectedHash = storedHash.substring(colonIndex + 1);
  const actualHash = await sha256Hex(salt + password);
  if (actualHash.length !== expectedHash.length) return false;
  let result = 0;
  for (let i = 0; i < actualHash.length; i++) {
    result |= actualHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return result === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 从请求头解析当前用户信息（不报错，未授权返回 null）
 * @returns AuthInfo 或 null（未授权）
 */
export async function getRequestUser(request: Request): Promise<AuthInfo | null> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7);
  return verifyAuthToken(token);
}

/**
 * 从请求中提取 token 并验证角色权限
 * @returns AuthInfo 或 null（未授权/权限不足）
 */
export async function verifyRequestRole(
  request: Request,
  requiredRole: UserRole = 'viewer'
): Promise<AuthInfo | null> {
  const auth = await getRequestUser(request);
  if (!auth) return null;
  if (requiredRole === 'admin' && auth.role !== 'admin') return null;
  return auth;
}

/**
 * 验证请求是否具有管理员权限
 * @returns AuthInfo 表示已授权，Response 表示权限不足（可直接返回）
 */
export async function requireAdminRole(request: Request): Promise<Response | AuthInfo> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const token = authHeader.substring(7);
  const auth = await verifyAuthToken(token);
  if (!auth) {
    return new Response(JSON.stringify({ error: '认证无效或已过期' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (auth.role !== 'admin') {
    return new Response(JSON.stringify({ error: '权限不足，需要管理员权限' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return auth;
}

/**
 * 验证请求是否具有管理员或部门管理者权限
 * @returns AuthInfo 表示已授权，Response 表示权限不足（可直接返回）
 */
export async function requireManagerOrAdmin(request: Request): Promise<Response | AuthInfo> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const token = authHeader.substring(7);
  const auth = await verifyAuthToken(token);
  if (!auth) {
    return new Response(JSON.stringify({ error: '认证无效或已过期' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (auth.role !== 'admin' && auth.role !== 'manager') {
    return new Response(JSON.stringify({ error: '权限不足，需要管理员或部门管理者权限' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return auth;
}

/**
 * 验证请求是否已登录（不限角色）
 * @returns [AuthInfo, null] 表示已授权，[null, Response] 表示未登录
 */
export async function requireAuth(request: Request): Promise<[AuthInfo, null] | [null, Response]> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return [null, new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })];
  }
  const token = authHeader.substring(7);
  const auth = await verifyAuthToken(token);
  if (!auth) {
    return [null, new Response(JSON.stringify({ error: '认证无效或已过期' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })];
  }
  return [auth, null];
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
export const AUTH_TOKEN_KEY = 'interview_auth_token';
