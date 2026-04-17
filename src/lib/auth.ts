// 简单密码认证工具

// 从环境变量读取密码，默认 admin123
const APP_PASSWORD = process.env.APP_PASSWORD || 'admin123';
// HMAC 密钥，用于签名 token
const SECRET_KEY = process.env.APP_SECRET || 'interview-tool-secret-key-2024';

// === 使用 Web Crypto API（兼容 Edge Runtime 和 Node.js）===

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
  // 转换为 hex 字符串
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

// 验证密码（仅在 Node.js 端调用，非 Edge）
export function verifyPassword(password: string): boolean {
  // 简单比较，个人工具足够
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

// 检查 IP 是否被锁定
export function isIpLocked(ip: string): { locked: boolean; remainingMs: number } {
  const attempt = failedAttempts.get(ip);
  if (!attempt) return { locked: false, remainingMs: 0 };

  if (attempt.lockedUntil > Date.now()) {
    return { locked: true, remainingMs: attempt.lockedUntil - Date.now() };
  }

  // 锁定已过期，重置
  failedAttempts.delete(ip);
  return { locked: false, remainingMs: 0 };
}

// 记录一次失败
export function recordFailedAttempt(ip: string): void {
  const attempt = failedAttempts.get(ip) || { count: 0, lockedUntil: 0 };

  attempt.count += 1;
  if (attempt.count >= MAX_ATTEMPTS) {
    attempt.lockedUntil = Date.now() + LOCK_DURATION;
    attempt.count = 0; // 重置计数，锁定结束后重新计算
  }

  failedAttempts.set(ip, attempt);
}

// 清除失败记录（登录成功后调用）
export function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}
