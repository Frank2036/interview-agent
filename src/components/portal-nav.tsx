'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { AUTH_TOKEN_KEY } from '@/lib/auth';
import { KNOWLEDGE_ENTRY_ENABLED } from '@/lib/feature-flags';
import { UserManageModal } from './user-manage-modal';

const NAV_ITEMS = [
  { href: '/', label: '技术图谱', icon: '◈', matchPrefixes: ['/'] },
  { href: '/capability-analysis', label: '能力清单', icon: '◉', matchPrefixes: ['/capability-analysis'] },
  { href: '/knowledge', label: '知识库', icon: '▤', matchPrefixes: ['/knowledge'] },
];

const TOOL_ITEMS = [
  { href: '/survey', label: '调研管理', icon: '◧', matchPrefixes: ['/survey', '/interview'], comingSoon: false },
  { href: '', label: '智能问答', icon: '◈', matchPrefixes: [] as string[], comingSoon: true },
  { href: '/reports', label: '报告生成', icon: '▤', matchPrefixes: ['/reports'], comingSoon: false },
  { href: '', label: '知识搜索', icon: '◉', matchPrefixes: [] as string[], comingSoon: true },
];

export function PortalNav() {
  const pathname = usePathname();
  const { authenticated, logout, role } = useAuth();

  const [adminOpen, setAdminOpen] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillResult, setBackfillResult] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedResult, setSeedResult] = useState<string | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrateResult, setMigrateResult] = useState<string | null>(null);
  const [batchUpdating, setBatchUpdating] = useState(false);
  const [batchUpdateResult, setBatchUpdateResult] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [removingCirculation, setRemovingCirculation] = useState(false);
  const [removeCirculationResult, setRemoveCirculationResult] = useState('');
  const [userManageOpen, setUserManageOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [auditLogOpen, setAuditLogOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [exportOptions, setExportOptions] = useState({ summary: true, scoreTable: true, scoringStandard: true, vendor: true, expert: true });
  const adminRef = useRef<HTMLDivElement>(null);

  // 点击外部关闭菜单
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) {
        setAdminOpen(false);
      }
    };
    if (adminOpen) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [adminOpen]);

  const handleBackfill = useCallback(async () => {
    setBackfilling(true);
    setBackfillResult(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/backfill-ratings', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setBackfillResult(`完成，更新 ${data.updated} 条记录`);
      } else {
        setBackfillResult(`失败: ${data.error || '未知错误'}`);
      }
    } catch (err) {
      setBackfillResult(`请求失败: ${(err as Error).message}`);
    } finally {
      setBackfilling(false);
    }
  }, []);

  const handleSeedCapabilities = useCallback(async () => {
    setSeeding(true);
    setSeedResult(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/seed-capabilities', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setSeedResult(data.message);
      } else {
        setSeedResult(`失败: ${data.error || '未知错误'}`);
      }
    } catch (err) {
      setSeedResult(`请求失败: ${(err as Error).message}`);
    } finally {
      setSeeding(false);
    }
  }, []);

  const handleMigrate = useCallback(async () => {
    if (!confirm('确认执行结构变更？将删除信创方案5题+软件评测1题，新增信创改造1题，迁移已有评分数据。此操作不可撤销。')) return;
    setMigrating(true);
    setMigrateResult(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/migrate-categories', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setMigrateResult(data.skipped ? '已执行过，跳过' : data.message);
      } else {
        setMigrateResult(`失败: ${data.error || '未知错误'}`);
      }
    } catch (err) {
      setMigrateResult(`请求失败: ${(err as Error).message}`);
    } finally {
      setMigrating(false);
    }
  }, []);

  const handleBatchUpdateScores = useCallback(async () => {
    if (!confirm('确认批量更新所有已完成访谈的打分表？每条约需10-30秒，请耐心等待。')) return;
    setBatchUpdating(true);
    setBatchUpdateResult(null);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/batch-update-scores', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) {
        setBatchUpdateResult(`HTTP错误: ${res.status}`);
        return;
      }
      const reader = res.body?.getReader();
      if (!reader) {
        setBatchUpdateResult('无法读取响应流');
        return;
      }
      const decoder = new TextDecoder();
      let lastMessage = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'progress') {
                lastMessage = data.message;
                setBatchUpdateResult(lastMessage);
              } else if (data.type === 'complete') {
                setBatchUpdateResult(data.message);
              }
            } catch { /* ignore parse errors */ }
          }
        }
      }
    } catch (err) {
      setBatchUpdateResult(`请求失败: ${(err as Error).message}`);
    } finally {
      setBatchUpdating(false);
    }
  }, []);

  const handleBackup = useCallback(async () => {
    if (!confirm('确认备份数据？将导出数据库和录音文件为ZIP下载。')) return;
    setBackingUp(true);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '备份失败' }));
        alert(err.error || '备份失败');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/);
      a.download = match ? match[1] : `backup_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`备份失败: ${(err as Error).message}`);
    } finally {
      setBackingUp(false);
    }
  }, []);

  const handleExport = useCallback(async () => {
    setExporting(true);
    setShowExportOptions(false);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const params = new URLSearchParams();
      params.set('summary', String(exportOptions.summary));
      params.set('scoreTable', String(exportOptions.scoreTable));
      params.set('scoringStandard', String(exportOptions.scoringStandard));
      params.set('vendor', String(exportOptions.vendor));
      params.set('expert', String(exportOptions.expert));

      const res = await fetch(`/api/interviews/export?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: '导出失败' }));
        alert(err.error || '导出失败');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('content-disposition') || '';
      const match = disposition.match(/filename\*?=(?:UTF-8''(.+)|"?([^"]+)"?)/);
      a.download = match ? (match[1] ? decodeURIComponent(match[1]) : match[2]) : `数据导出.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(`导出失败: ${(err as Error).message}`);
    } finally {
      setExporting(false);
    }
  }, [exportOptions]);

  const handleRemoveCirculation = useCallback(async () => {
    if (!confirm('确定删除"流通技术"能力项？\n\n将删除题目、评分数据和能力说明，此操作不可恢复。建议先执行数据备份。\n\n删除后请手动点击"批量更新打分表"重新生成打分表。')) return;
    setRemovingCirculation(true);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/admin/migrate-remove-circulation', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message || '删除流通技术完成');
      } else {
        alert(`操作失败: ${data.error || '未知错误'}`);
      }
    } catch (err) {
      alert(`操作失败: ${(err as Error).message}`);
    } finally {
      setRemovingCirculation(false);
    }
  }, []);

  // 汇报页面独立全屏，不显示导航栏（必须在所有 hooks 之后）
  if (pathname === '/report') return null;

  const isActive = (item: { href: string; matchPrefixes: string[] }) => {
    if (item.href === '/') return pathname === '/';
    return item.matchPrefixes.some(prefix => pathname.startsWith(prefix));
  };

  return (
    <nav style={{
      display: 'flex',
      alignItems: 'center',
      height: '48px',
      padding: '0 20px',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      boxShadow: '0 2px 8px rgba(102, 126, 234, 0.3)',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      {/* Logo/Brand */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        marginRight: '28px',
        cursor: 'default',
      }}>
        <span style={{
          fontSize: '18px',
          fontWeight: 800,
          color: '#fff',
          letterSpacing: '0.5px',
        }}>
          天智院技术管理门户
        </span>
      </div>

      {/* 核心功能导航 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
      }}>
        <span style={{
          fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.55)',
          marginRight: 4, paddingLeft: 6,
          borderLeft: '2px solid rgba(167,139,250,0.6)',
          letterSpacing: '0.5px',
        }}>核心功能</span>
        {NAV_ITEMS.map(item => {
          const active = isActive(item);
          // 知识库入口开关关闭时，导航项置为不可用（置灰 + “更新中”提示）
          const disabled = item.href === '/knowledge' && !KNOWLEDGE_ENTRY_ENABLED;

          if (disabled) {
            return (
              <span
                key={item.href}
                title="知识库更新中，暂未开放"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '7px',
                  fontSize: '13px',
                  fontWeight: 400,
                  color: 'rgba(255,255,255,0.4)',
                  background: 'transparent',
                  border: '1px solid transparent',
                  cursor: 'not-allowed',
                  userSelect: 'none',
                }}
              >
                <span style={{ fontSize: '14px', opacity: 0.6 }}>{item.icon}</span>
                {item.label}
                <span style={{ fontSize: 8, padding: '1px 4px', borderRadius: 3, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.6)' }}>
                  更新中
                </span>
              </span>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                fontSize: '13px',
                fontWeight: active ? 600 : 400,
                color: active ? '#fff' : 'rgba(255,255,255,0.75)',
                background: active ? 'rgba(255,255,255,0.2)' : 'transparent',
                textDecoration: 'none',
                transition: 'all 0.2s',
                border: active ? '1px solid rgba(255,255,255,0.3)' : '1px solid transparent',
              }}
              onMouseEnter={e => {
                if (!active) {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                  e.currentTarget.style.color = '#fff';
                }
              }}
              onMouseLeave={e => {
                if (!active) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'rgba(255,255,255,0.75)';
                }
              }}
            >
              <span style={{ fontSize: '14px' }}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* 分隔区域 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 4px' }}>
        <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.15)' }} />
      </div>

      {/* 常用工具区 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
      }}>
        <span style={{
          fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.45)',
          marginRight: 4, paddingLeft: 6,
          borderLeft: '2px solid rgba(148,163,184,0.4)',
          letterSpacing: '0.5px',
        }}>常用工具</span>
        {TOOL_ITEMS.filter(item => role === 'admin' || item.href !== '/survey').map(item => {
          const active = !item.comingSoon && isActive(item);

          if (item.comingSoon) {
            return (
              <span
                key={item.label}
                title="即将上线"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '7px',
                  fontSize: '13px',
                  color: 'rgba(255,255,255,0.35)',
                  cursor: 'default',
                  textDecoration: 'none',
                  border: '1px solid transparent',
                }}
              >
                <span style={{ fontSize: '14px' }}>{item.icon}</span>
                {item.label}
              </span>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                fontSize: '13px',
                fontWeight: active ? 600 : 400,
                color: active ? '#fff' : 'rgba(255,255,255,0.75)',
                background: active ? 'rgba(255,255,255,0.2)' : 'transparent',
                textDecoration: 'none',
                transition: 'all 0.2s',
                border: active ? '1px solid rgba(255,255,255,0.3)' : '1px solid transparent',
              }}
              onMouseEnter={e => {
                if (!active) {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                  e.currentTarget.style.color = '#fff';
                }
              }}
              onMouseLeave={e => {
                if (!active) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'rgba(255,255,255,0.75)';
                }
              }}
            >
              <span style={{ fontSize: '14px' }}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* 右侧：管理 + 登出 + 版本号 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {authenticated && (
          <>
            {/* 管理菜单 - 仅管理员可见 */}
            {role === 'admin' && (
            <div ref={adminRef} style={{ position: 'relative' }}>
              <button
                onClick={() => { setAdminOpen(!adminOpen); setBackfillResult(null); }}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.3)',
                  background: adminOpen ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.8)',
                  fontSize: 11,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.2)';
                  e.currentTarget.style.color = '#fff';
                }}
                onMouseLeave={e => {
                  if (!adminOpen) {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                    e.currentTarget.style.color = 'rgba(255,255,255,0.8)';
                  }
                }}
              >
                管理员
              </button>
              {adminOpen && (
                <div style={{
                  position: 'absolute', right: 0, top: '100%', marginTop: 6,
                  background: '#1e293b', border: '1px solid rgba(148,163,184,0.2)',
                  borderRadius: 8, padding: 12, minWidth: 240, zIndex: 200,
                  boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
                }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>数据维护</div>
                  <button
                    onClick={handleBackfill}
                    disabled={backfilling}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: backfilling ? 'rgba(148,163,184,0.1)' : 'rgba(102,126,234,0.15)',
                      color: backfilling ? '#64748b' : '#c7d2fe',
                      fontSize: 12, cursor: backfilling ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {backfilling ? '执行中...' : '回填评分数据'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    从评分表解析评分写入结构化字段，已有评分不会被覆盖
                  </div>
                  {backfillResult && (
                    <div style={{
                      fontSize: 11, marginTop: 8, padding: '6px 8px', borderRadius: 4,
                      background: backfillResult.startsWith('完成') ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                      color: backfillResult.startsWith('完成') ? '#4ade80' : '#f87171',
                    }}>
                      {backfillResult}
                    </div>
                  )}

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>知识库初始化</div>
                  <button
                    onClick={handleSeedCapabilities}
                    disabled={seeding}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: seeding ? 'rgba(148,163,184,0.1)' : 'rgba(34,211,238,0.15)',
                      color: seeding ? '#64748b' : '#a5f3fc',
                      fontSize: 12, cursor: seeding ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {seeding ? '执行中...' : '初始化知识库'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    创建文件存储桶 + 写入能力说明，已有数据会被更新
                  </div>
                  {seedResult && (
                    <div style={{
                      fontSize: 11, marginTop: 8, padding: '6px 8px', borderRadius: 4,
                      background: seedResult.startsWith('初始化完成') ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                      color: seedResult.startsWith('初始化完成') ? '#4ade80' : '#f87171',
                    }}>
                      {seedResult}
                    </div>
                  )}

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>结构变更</div>
                  <button
                    onClick={handleMigrate}
                    disabled={migrating}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: migrating ? 'rgba(148,163,184,0.1)' : 'rgba(251,146,60,0.15)',
                      color: migrating ? '#64748b' : '#fed7aa',
                      fontSize: 12, cursor: migrating ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {migrating ? '执行中...' : '合并信创方案到定制开发'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    删除信创方案4题+软件评测1题，新增信创改造题，迁移已有评分
                  </div>
                  {migrateResult && (
                    <div style={{
                      fontSize: 11, marginTop: 8, padding: '6px 8px', borderRadius: 4,
                      background: migrateResult.startsWith('迁移完成') || migrateResult.startsWith('已执行') ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                      color: migrateResult.startsWith('迁移完成') || migrateResult.startsWith('已执行') ? '#4ade80' : '#f87171',
                    }}>
                      {migrateResult}
                    </div>
                  )}

                  <button
                    onClick={handleRemoveCirculation}
                    disabled={removingCirculation}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: removingCirculation ? 'rgba(148,163,184,0.1)' : 'rgba(239,68,68,0.12)',
                      color: removingCirculation ? '#64748b' : '#fca5a5',
                      fontSize: 12, cursor: removingCirculation ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {removingCirculation ? '执行中...' : '删除流通技术能力项'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    删除流通技术题目及评分，数据管理5项→4项，完成后请批量更新打分表
                  </div>
                  {removeCirculationResult && (
                    <div style={{
                      fontSize: 11, marginTop: 8, padding: '6px 8px', borderRadius: 4,
                      background: removeCirculationResult.startsWith('删除完成') || removeCirculationResult.startsWith('已执行') ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                      color: removeCirculationResult.startsWith('删除完成') || removeCirculationResult.startsWith('已执行') ? '#4ade80' : '#f87171',
                    }}>
                      {removeCirculationResult}
                    </div>
                  )}

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>用户管理</div>
                  <button
                    onClick={() => { setAdminOpen(false); setUserManageOpen(true); }}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(34,197,94,0.15)',
                      color: '#86efac', fontSize: 12, cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    管理登记用户
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    添加/删除可登录用户，用户名用于审计追溯
                  </div>

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>审计日志</div>
                  <button
                    onClick={() => { setAdminOpen(false); setAuditLogOpen(true); }}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: 'rgba(99,102,241,0.15)',
                      color: '#a5b4fc', fontSize: 12, cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    查看审计日志
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    查看数据变更操作记录
                  </div>

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>数据导出</div>
                  {!showExportOptions ? (
                    <button
                      onClick={() => setShowExportOptions(true)}
                      disabled={exporting}
                      style={{
                        width: '100%', padding: '8px 12px', borderRadius: 6,
                        border: '1px solid rgba(148,163,184,0.2)',
                        background: 'rgba(234,179,8,0.15)',
                        color: '#fde047', fontSize: 12, cursor: exporting ? 'not-allowed' : 'pointer',
                        transition: 'all 0.2s',
                      }}
                    >
                      {exporting ? '导出中...' : '导出数据'}
                    </button>
                  ) : (
                    <div style={{ background: 'rgba(234,179,8,0.08)', borderRadius: 6, padding: 10, border: '1px solid rgba(234,179,8,0.2)' }}>
                      <div style={{ fontSize: 11, color: '#cbd5e1', marginBottom: 8 }}>选择导出内容：</div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, cursor: 'pointer', fontSize: 12, color: '#e2e8f0' }}>
                        <input type="checkbox" checked={exportOptions.summary} onChange={e => setExportOptions(prev => ({ ...prev, summary: e.target.checked }))} />
                        访谈纪要
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, cursor: 'pointer', fontSize: 12, color: '#e2e8f0' }}>
                        <input type="checkbox" checked={exportOptions.scoreTable} onChange={e => setExportOptions(prev => ({ ...prev, scoreTable: e.target.checked }))} />
                        打分表
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, cursor: 'pointer', fontSize: 12, color: '#e2e8f0' }}>
                        <input type="checkbox" checked={exportOptions.scoringStandard} onChange={e => setExportOptions(prev => ({ ...prev, scoringStandard: e.target.checked }))} />
                        评分标准说明
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, cursor: 'pointer', fontSize: 12, color: '#e2e8f0' }}>
                        <input type="checkbox" checked={exportOptions.vendor} onChange={e => setExportOptions(prev => ({ ...prev, vendor: e.target.checked }))} />
                        供应商能力评估
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, cursor: 'pointer', fontSize: 12, color: '#e2e8f0' }}>
                        <input type="checkbox" checked={exportOptions.expert} onChange={e => setExportOptions(prev => ({ ...prev, expert: e.target.checked }))} />
                        专家能力评估
                      </label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          onClick={handleExport}
                          disabled={exporting || (!exportOptions.summary && !exportOptions.scoreTable && !exportOptions.scoringStandard && !exportOptions.vendor && !exportOptions.expert)}
                          style={{
                            flex: 1, padding: '6px 8px', borderRadius: 4,
                            border: '1px solid rgba(234,179,8,0.3)',
                            background: 'rgba(234,179,8,0.2)',
                            color: '#fde047', fontSize: 11, cursor: exporting ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {exporting ? '导出中...' : '确认导出'}
                        </button>
                        <button
                          onClick={() => setShowExportOptions(false)}
                          style={{
                            padding: '6px 8px', borderRadius: 4,
                            border: '1px solid rgba(148,163,184,0.2)',
                            background: 'transparent',
                            color: '#94a3b8', fontSize: 11, cursor: 'pointer',
                          }}
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  )}
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    导出访谈纪要、打分表、评分标准、供应商/专家能力为Markdown文件
                  </div>

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>数据备份</div>
                  <button
                    onClick={handleBackup}
                    disabled={backingUp}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: backingUp ? 'rgba(148,163,184,0.1)' : 'rgba(14,165,233,0.15)',
                      color: backingUp ? '#64748b' : '#7dd3fc',
                      fontSize: 12, cursor: backingUp ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {backingUp ? '备份中...' : '一键备份'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    导出数据库+录音文件为ZIP下载（约1-2分钟）
                  </div>

                  <div style={{ borderTop: '1px solid rgba(148,163,184,0.15)', margin: '10px 0 8px' }} />
                  <div style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', marginBottom: 8 }}>打分表更新</div>
                  <button
                    onClick={handleBatchUpdateScores}
                    disabled={batchUpdating}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 6,
                      border: '1px solid rgba(148,163,184,0.2)',
                      background: batchUpdating ? 'rgba(148,163,184,0.1)' : 'rgba(168,85,247,0.15)',
                      color: batchUpdating ? '#64748b' : '#d8b4fe',
                      fontSize: 12, cursor: batchUpdating ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {batchUpdating ? '更新中...' : '批量更新打分表'}
                  </button>
                  <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>
                    重新生成所有已完成访谈的打分表（适配38项结构）
                  </div>
                  {batchUpdateResult && (
                    <div style={{
                      fontSize: 11, marginTop: 8, padding: '6px 8px', borderRadius: 4,
                      background: batchUpdateResult.includes('失败 0') || batchUpdateResult.startsWith('[')
                        ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                      color: batchUpdateResult.includes('失败 0') || batchUpdateResult.startsWith('[')
                        ? '#4ade80' : '#f87171',
                      maxHeight: 60, overflow: 'auto',
                    }}>
                      {batchUpdateResult}
                    </div>
                  )}
                </div>
              )}
            </div>
            )}

            <button
              onClick={() => setChangePasswordOpen(true)}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: '1px solid rgba(255,255,255,0.3)',
                background: 'rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.8)',
                fontSize: 11,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.2)';
                e.currentTarget.style.color = '#fff';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                e.currentTarget.style.color = 'rgba(255,255,255,0.8)';
              }}
            >
              修改密码
            </button>
            <button
              onClick={logout}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                border: '1px solid rgba(255,255,255,0.3)',
                background: 'rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.8)',
                fontSize: 11,
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.2)';
                e.currentTarget.style.color = '#fff';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                e.currentTarget.style.color = 'rgba(255,255,255,0.8)';
              }}
            >
              退出登录
            </button>
          </>
        )}
        <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '11px' }}>v1.13.0</span>
      </div>
      <UserManageModal open={userManageOpen} onClose={() => setUserManageOpen(false)} />
      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
      <AuditLogModal open={auditLogOpen} onClose={() => setAuditLogOpen(false)} />
    </nav>
  );
}

// === 修改密码弹窗 ===
function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (newPassword.length < 6) { setMessage({ type: 'error', text: '新密码至少6位' }); return; }
    if (newPassword !== confirmPassword) { setMessage({ type: 'error', text: '两次输入的新密码不一致' }); return; }
    setLoading(true);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage({ type: 'success', text: '密码修改成功' });
        setOldPassword(''); setNewPassword(''); setConfirmPassword('');
        setTimeout(() => { onClose(); setMessage(null); }, 1500);
      } else {
        setMessage({ type: 'error', text: data.error || '修改失败' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: `请求失败: ${(err as Error).message}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#1e293b', borderRadius: 12, padding: 28, width: 400, border: '1px solid rgba(148,163,184,0.2)' }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: '#f1f5f9', margin: '0 0 20px' }}>修改密码</h2>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input type="password" placeholder="当前密码" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 14, outline: 'none' }} />
          <input type="password" placeholder="新密码（至少6位）" value={newPassword} onChange={e => setNewPassword(e.target.value)} required style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 14, outline: 'none' }} />
          <input type="password" placeholder="确认新密码" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 14, outline: 'none' }} />
          {message && <div style={{ fontSize: 13, padding: '8px 12px', borderRadius: 6, background: message.type === 'success' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: message.type === 'success' ? '#4ade80' : '#f87171' }}>{message.text}</div>}
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="submit" disabled={loading} style={{ flex: 1, padding: '10px', borderRadius: 8, border: 'none', background: loading ? 'rgba(102,126,234,0.3)' : 'linear-gradient(135deg,#667eea,#764ba2)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer' }}>{loading ? '提交中...' : '确认修改'}</button>
            <button type="button" onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)', background: 'transparent', color: '#94a3b8', fontSize: 14, cursor: 'pointer' }}>取消</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// === 审计日志弹窗 ===
function AuditLogModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [logs, setLogs] = useState<Array<{ id: string; user: string; resource: string; action: string; detail: Record<string, unknown> | null; ip: string | null; created_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [resourceFilter, setResourceFilter] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const params = resourceFilter ? `?resource=${resourceFilter}` : '';
      const res = await fetch(`/api/admin/audit-logs${params}`, { headers: { 'Authorization': `Bearer ${token}` } });
      const data = await res.json();
      if (data.success) setLogs(data.data || []);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, [resourceFilter]);

  useEffect(() => {
    if (open) loadLogs();
  }, [open, loadLogs]);

  if (!open) return null;

  const resourceTypes = ['', 'vendor', 'expert', 'interview', 'knowledge_doc', 'user', 'question', 'capability_description', 'generated_report', 'auth'];

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#1e293b', borderRadius: 12, padding: 24, width: 700, maxWidth: '90vw', maxHeight: '80vh', display: 'flex', flexDirection: 'column', border: '1px solid rgba(148,163,184,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#f1f5f9', margin: 0 }}>审计日志</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={resourceFilter} onChange={e => setResourceFilter(e.target.value)} style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(15,23,42,0.6)', color: '#e2e8f0', fontSize: 12, outline: 'none' }}>
              {resourceTypes.map(r => <option key={r} value={r}>{r || '全部类型'}</option>)}
            </select>
            <button onClick={loadLogs} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)', background: 'rgba(102,126,234,0.15)', color: '#c7d2fe', fontSize: 12, cursor: 'pointer' }}>刷新</button>
            <button onClick={onClose} style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid rgba(148,163,184,0.2)', background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>关闭</button>
          </div>
        </div>
        <div style={{ overflow: 'auto', flex: 1 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>加载中...</div>
          ) : logs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>暂无日志</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '2px solid rgba(148,163,184,0.15)' }}>
                  <th style={{ padding: '8px 6px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>时间</th>
                  <th style={{ padding: '8px 6px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>用户</th>
                  <th style={{ padding: '8px 6px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>资源</th>
                  <th style={{ padding: '8px 6px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>操作</th>
                  <th style={{ padding: '8px 6px', textAlign: 'left', color: '#64748b', fontWeight: 600 }}>详情</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log.id} style={{ borderBottom: '1px solid rgba(148,163,184,0.06)' }}>
                    <td style={{ padding: '6px', color: '#64748b', whiteSpace: 'nowrap' }}>{new Date(log.created_at).toLocaleString('zh-CN')}</td>
                    <td style={{ padding: '6px', color: '#e2e8f0' }}>{log.user}</td>
                    <td style={{ padding: '6px', color: '#a5b4fc' }}>{log.resource}</td>
                    <td style={{ padding: '6px', color: '#94a3b8' }}>{log.action}</td>
                    <td style={{ padding: '6px', color: '#64748b', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{log.detail ? JSON.stringify(log.detail) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
