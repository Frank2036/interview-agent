// 简单密码认证工具
// 使用 Web Crypto API（兼容 Edge Runtime 和 Node.js）

// 从环境变量读取密码，默认 admin123
const APP_PASSWORD = process.env.APP_PASSWORD || 'admin123';
// HMAC 密钥，用于签名 token
const SECRET_KEY = process.env.APP_SECRET || 'interview-tool-secret-key-2024';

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

// 生成签名 token
export async function generateAuthToken(): Promise<string> {
  const timestamp = Date.now().toString();
  const signature = await hmacSign(timestamp);
  return `${timestamp}.${signature}`;
}

// 验证 token 有效性
export async function verifyAuthToken(token: string): Promise<boolean> {
  try {
    const dotIndex = token.indexOf('.');
    if (dotIndex === -1) return false;
    const payload = token.substring(0, dotIndex);
    const signature = token.substring(dotIndex + 1);

    // 检查 token 是否过期（7天）
    const tokenAge = Date.now() - parseInt(payload, 10);
    if (isNaN(tokenAge) || tokenAge > 7 * 24 * 60 * 60 * 1000) return false;

    const expected = await hmacSign(payload);
    // 恒定时间比较防时序攻击
    if (signature.length !== expected.length) return false;
    let result = 0;
    for (let i = 0; i < signature.length; i++) {
      result |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return result === 0;
  } catch {
    return false;
  }
}

// 验证密码
export function verifyPassword(password: string): boolean {
  const expected = APP_PASSWORD;
  if (password.length !== expected.length) return false;
  let result = 0;
  for (let i = 0; i < password.length; i++) {
    result |= password.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return result === 0;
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

// Cookie 配置辅助：根据请求协议自动判断 Secure/SameSite
export function getCookieOptions(request: Request) {
  const isSecure = request.headers.get('x-forwarded-proto') === 'https'
    || new URL(request.url).protocol === 'https:'
    || process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' as const : 'lax' as const,
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 天
  };
}
