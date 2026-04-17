// 简单密码认证工具
// 使用 Web Crypto API（兼容 Edge Runtime 和 Node.js）

// 从环境变量读取密码和密钥，优先使用环境变量，否则使用内置默认值
const APP_PASSWORD = process.env.APP_PASSWORD || 'Havearest20240801';
// HMAC 密钥，用于签名 token（生产环境务必通过环境变量 APP_SECRET 设置独立密钥）
const SECRET_KEY = process.env.APP_SECRET || 'cfbabbd37b7a7e15b8b1bcf32b33bbd154ef81bcc0dd5d4dd07ea02f26df10df';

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

// localStorage token 管理常量
// 注意：此常量仅供前端使用，单独导出避免影响 Fast Refresh
export const AUTH_TOKEN_KEY = 'interview_auth_token';
