'use client';

import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { AUTH_TOKEN_KEY } from '@/lib/auth';

interface AuthContextType {
  authenticated: boolean;
  loading: boolean;
  role: 'admin' | 'viewer' | 'manager' | null;
  username: string | null;
  displayName: string | null;
  mustChangePassword: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  changePassword: (oldPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  clearMustChangePassword: () => void;
}

const AuthContext = createContext<AuthContextType>({
  authenticated: false,
  loading: true,
  role: null,
  username: null,
  displayName: null,
  mustChangePassword: false,
  login: async () => ({ success: false }),
  logout: () => {},
  changePassword: async () => ({ success: false }),
  clearMustChangePassword: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

// 获取 localStorage 中的 token
function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

// 存储 token 到 localStorage
function setStoredToken(token: string): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

// 清除 localStorage 中的 token 和认证信息
function clearStoredToken(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem('interview_auth_role');
  localStorage.removeItem('interview_auth_username');
  localStorage.removeItem('interview_auth_display_name');
}

// 获取存储的 role
function getStoredRole(): 'admin' | 'viewer' | 'manager' | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('interview_auth_role');
  if (stored === 'admin' || stored === 'viewer' || stored === 'manager') return stored;
  return null;
}

// 存储 role
function setStoredRole(role: 'admin' | 'viewer' | 'manager'): void {
  localStorage.setItem('interview_auth_role', role);
}

// 获取存储的 username
function getStoredUsername(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('interview_auth_username');
}

// 存储 username
function setStoredUsername(username: string): void {
  localStorage.setItem('interview_auth_username', username);
}

// 获取存储的 displayName
function getStoredDisplayName(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('interview_auth_display_name');
}

// 存储 displayName
function setStoredDisplayName(name: string): void {
  localStorage.setItem('interview_auth_display_name', name);
}

interface LoginModalProps {
  onLogin: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
}

function LoginModal({ onLogin }: LoginModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const result = await onLogin(username, password);
    if (!result.success) {
      setError(result.error || '登录失败');
    }
    setLoading(false);
  };

  const inputStyle = {
    width: '100%' as const,
    padding: '10px 16px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    outline: 'none',
    fontSize: 14,
    transition: 'border-color 0.2s',
  };

  // 即使未 mount 也渲染基础结构，避免 JS chunk 加载失败时用户完全卡住
  if (!mounted) {
    return createPortal(
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.5)',
      }}>
        <div style={{ width: '100%', maxWidth: 380, margin: '0 16px' }}>
          <div style={{
            background: '#fff',
            borderRadius: 16,
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            padding: 32,
          }}>
            <div style={{ textAlign: 'center', marginBottom: 32 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1f2937', margin: 0 }}>天智院技术管理门户</h1>
              <p style={{ color: '#9ca3af', marginTop: 8, fontSize: 14 }}>加载中...</p>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 99999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(0, 0, 0, 0.5)',
    }}>
      <div style={{ width: '100%', maxWidth: 380, margin: '0 16px' }}>
        <div style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
          padding: 32,
        }}>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1f2937', margin: 0 }}>天智院技术管理门户</h1>
            <p style={{ color: '#9ca3af', marginTop: 8, fontSize: 14 }}>请输入用户名和密码</p>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <label htmlFor="login-username" style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#374151', marginBottom: 4 }}>
                用户名
              </label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入登记的用户名"
                required
                autoFocus
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="login-password" style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#374151', marginBottom: 4 }}>
                访问密码
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                required
                style={inputStyle}
              />
            </div>

            {error && (
              <div style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '10px 16px',
                borderRadius: 8,
                fontSize: 14,
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '10px 0',
                color: '#fff',
                fontWeight: 500,
                borderRadius: 8,
                border: 'none',
                fontSize: 14,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1,
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                boxShadow: '0 4px 15px rgba(102, 126, 234, 0.4)',
              }}
            >
              {loading ? '验证中...' : '进 入'}
            </button>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}

function ChangePasswordModal({ onChangePassword, forced }: { onChangePassword: (oldPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>; forced?: boolean }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    if (newPassword.length < 6) {
      setError('新密码至少6位');
      return;
    }
    setLoading(true);
    const result = await onChangePassword(oldPassword, newPassword);
    if (!result.success) {
      setError(result.error || '修改失败');
    }
    setLoading(false);
  };

  const inputStyle = {
    width: '100%' as const,
    padding: '10px 16px',
    border: '1px solid #d1d5db',
    borderRadius: 8,
    outline: 'none',
    fontSize: 14,
  };

  return createPortal(
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999,
      display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0, 0, 0, 0.5)',
    }}>
      <div style={{ width: '100%', maxWidth: 380, margin: '0 16px' }}>
        <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', padding: 32 }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, color: '#1f2937', margin: 0 }}>修改密码</h1>
            <p style={{ color: '#9ca3af', marginTop: 8, fontSize: 13 }}>
              {forced ? '首次登录请修改默认密码' : '请设置新的密码'}
            </p>
          </div>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#374151', marginBottom: 4 }}>旧密码</label>
              <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required autoFocus style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#374151', marginBottom: 4 }}>新密码</label>
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required style={inputStyle} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 14, fontWeight: 500, color: '#374151', marginBottom: 4 }}>确认新密码</label>
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required style={inputStyle} />
            </div>
            {error && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 16px', borderRadius: 8, fontSize: 14 }}>
                {error}
              </div>
            )}
            <button type="submit" disabled={loading} style={{
              width: '100%', padding: '10px 0', color: '#fff', fontWeight: 500, borderRadius: 8, border: 'none', fontSize: 14,
              cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.6 : 1,
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            }}>
              {loading ? '修改中...' : '确认修改'}
            </button>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState<'admin' | 'viewer' | 'manager'>('viewer');
  const [username, setUsername] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  // 初始化：检查 localStorage 中是否有有效 token
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    // 向后端验证 token 有效性
    fetch('/api/auth/session', {
      headers: { 'Authorization': `Bearer ${token}` },
    })
      .then(res => res.json())
      .then(data => {
        if (data.authenticated) {
          setAuthenticated(true);
          if (data.role === 'admin' || data.role === 'viewer' || data.role === 'manager') {
            setRole(data.role);
            setStoredRole(data.role);
          }
          if (data.username) {
            setUsername(data.username);
            setStoredUsername(data.username);
          }
        } else {
          clearStoredToken();
        }
      })
      .catch(() => {
        clearStoredToken();
      })
      .finally(() => setLoading(false));
  }, []);

  // 监听 API 401 事件，自动注销并弹出登录框
  useEffect(() => {
    const handleUnauthorized = () => {
      clearStoredToken();
      setAuthenticated(false);
      setRole('viewer');
      setUsername(null);
      setDisplayName(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = useCallback(async (uname: string, pwd: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: uname, password: pwd }),
      });
      const data = await res.json();
      if (data.success && data.token) {
        setStoredToken(data.token);
        setAuthenticated(true);
        if (data.role === 'admin' || data.role === 'viewer' || data.role === 'manager') {
          setRole(data.role);
          setStoredRole(data.role);
        }
        if (data.username) {
          setUsername(data.username);
          setStoredUsername(data.username);
        }
        if (data.displayName) {
          setDisplayName(data.displayName);
          setStoredDisplayName(data.displayName);
        }
        if (data.mustChangePassword) {
          setMustChangePassword(true);
        }
        return { success: true };
      }
      return { success: false, error: data.error || '登录失败' };
    } catch {
      return { success: false, error: '网络错误' };
    }
  }, []);

  const changePassword = useCallback(async (oldPassword: string, newPassword: string) => {
    try {
      const token = getStoredToken();
      if (!token) return { success: false, error: '未登录' };
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const data = await res.json();
      if (data.success) {
        setMustChangePassword(false);
        return { success: true };
      }
      return { success: false, error: data.error || '修改失败' };
    } catch {
      return { success: false, error: '网络错误' };
    }
  }, []);

  const clearMustChangePassword = useCallback(() => {
    setMustChangePassword(false);
  }, []);

  const logout = useCallback(() => {
    clearStoredToken();
    setAuthenticated(false);
    setRole('viewer');
    setUsername(null);
    setDisplayName(null);
    setMustChangePassword(false);
  }, []);

  return (
    <AuthContext.Provider value={{ authenticated, loading, login, logout, role, username, displayName, mustChangePassword, changePassword, clearMustChangePassword }}>
      {children}
      {!loading && !authenticated && <LoginModal onLogin={login} />}
      {!loading && authenticated && mustChangePassword && (
        <ChangePasswordModal onChangePassword={changePassword} forced />
      )}
    </AuthContext.Provider>
  );
}
