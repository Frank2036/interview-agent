'use client';

import { useState, useEffect, useCallback } from 'react';
import { AUTH_TOKEN_KEY } from '@/lib/auth';

interface User {
  id: string;
  username: string;
  display_name: string | null;
  role: string;
  created_at: string;
}

interface UserManageModalProps {
  open: boolean;
  onClose: () => void;
}

export function UserManageModal({ open, onClose }: UserManageModalProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'viewer' | 'manager'>('viewer');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/users', {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setUsers(data.data);
      }
    } catch {
      setError('获取用户列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchUsers();
      setError(null);
    }
  }, [open, fetchUsers]);

  const handleAdd = async () => {
    if (!newUsername.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newUsername.trim(), display_name: newDisplayName.trim() || null, role: newRole }),
      });
      const data = await res.json();
      if (data.success) {
        setNewUsername('');
        setNewDisplayName('');
        setNewRole('viewer');
        fetchUsers();
      } else {
        setError(data.error || '添加失败');
      }
    } catch {
      setError('请求失败');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: string, username: string) => {
    if (!confirm(`确定要删除用户 "${username}" 吗？`)) return;
    setError(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch(`/api/users/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchUsers();
      } else {
        setError(data.error || '删除失败');
      }
    } catch {
      setError('请求失败');
    }
  };

  if (!open) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: '#1e293b', borderRadius: 12, padding: 24, width: 520, maxHeight: '80vh',
        overflow: 'auto', border: '1px solid rgba(148,163,184,0.2)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, color: '#f1f5f9', fontSize: 16, fontWeight: 600 }}>用户管理</h3>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', color: '#94a3b8', fontSize: 18, cursor: 'pointer', padding: 4,
          }}>✕</button>
        </div>

        {error && (
          <div style={{ padding: '8px 12px', borderRadius: 6, background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: 12, marginBottom: 12 }}>
            {error}
          </div>
        )}

        {/* 添加用户 */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          <input
            value={newUsername}
            onChange={e => setNewUsername(e.target.value)}
            placeholder="用户名（必填）"
            style={{
              flex: 1, minWidth: 120, padding: '8px 12px', borderRadius: 6,
              border: '1px solid rgba(148,163,184,0.3)', background: '#0f172a', color: '#f1f5f9', fontSize: 13,
            }}
            onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
          />
          <input
            value={newDisplayName}
            onChange={e => setNewDisplayName(e.target.value)}
            placeholder="显示名称（选填）"
            style={{
              flex: 1, minWidth: 120, padding: '8px 12px', borderRadius: 6,
              border: '1px solid rgba(148,163,184,0.3)', background: '#0f172a', color: '#f1f5f9', fontSize: 13,
            }}
            onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
          />
          <select
            value={newRole}
            onChange={e => setNewRole(e.target.value as 'admin' | 'viewer' | 'manager')}
            style={{
              padding: '8px 12px', borderRadius: 6,
              border: '1px solid rgba(148,163,184,0.3)', background: '#0f172a', color: '#f1f5f9', fontSize: 13,
            }}
          >
            <option value="viewer">只读</option>
            <option value="manager">部门管理者</option>
            <option value="admin">管理员</option>
          </select>
          <button
            onClick={handleAdd}
            disabled={adding || !newUsername.trim()}
            style={{
              padding: '8px 16px', borderRadius: 6,
              border: '1px solid rgba(148,163,184,0.2)',
              background: adding ? 'rgba(148,163,184,0.1)' : 'rgba(102,126,234,0.2)',
              color: adding ? '#64748b' : '#c7d2fe', fontSize: 13,
              cursor: adding || !newUsername.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {adding ? '添加中...' : '添加'}
          </button>
        </div>

        {/* 用户列表 */}
        {loading ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>加载中...</div>
        ) : users.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>暂无用户</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(148,163,184,0.15)' }}>
                <th style={{ textAlign: 'left', padding: '8px 6px', color: '#94a3b8', fontSize: 11, fontWeight: 600 }}>用户名</th>
                <th style={{ textAlign: 'left', padding: '8px 6px', color: '#94a3b8', fontSize: 11, fontWeight: 600 }}>显示名称</th>
                <th style={{ textAlign: 'left', padding: '8px 6px', color: '#94a3b8', fontSize: 11, fontWeight: 600 }}>角色</th>
                <th style={{ textAlign: 'right', padding: '8px 6px', color: '#94a3b8', fontSize: 11, fontWeight: 600 }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.08)' }}>
                  <td style={{ padding: '10px 6px', color: '#f1f5f9', fontSize: 13 }}>{user.username}</td>
                  <td style={{ padding: '10px 6px', color: '#cbd5e1', fontSize: 13 }}>{user.display_name || '-'}</td>
                  <td style={{ padding: '10px 6px' }}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 4, fontSize: 11,
                      background: user.role === 'admin' ? 'rgba(251,191,36,0.15)' : 'rgba(148,163,184,0.15)',
                      color: user.role === 'admin' ? '#fbbf24' : '#94a3b8',
                    }}>
                      {user.role === 'admin' ? '管理员' : '只读'}
                    </span>
                  </td>
                  <td style={{ padding: '10px 6px', textAlign: 'right' }}>
                    <button
                      onClick={() => handleDelete(user.id, user.username)}
                      style={{
                        padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(239,68,68,0.3)',
                        background: 'rgba(239,68,68,0.1)', color: '#f87171', fontSize: 11, cursor: 'pointer',
                      }}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div style={{ marginTop: 16, fontSize: 11, color: '#475569', lineHeight: 1.6 }}>
          说明：用户登录时需输入已登记的用户名。角色由登录密码决定（管理员密码→管理员，只读密码→只读），用户表中的角色仅供参考。
        </div>
      </div>
    </div>
  );
}
