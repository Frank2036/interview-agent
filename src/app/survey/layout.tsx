'use client';

import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

const SUB_NAV = [
  { key: 'interview', label: '调研访谈', path: '/survey/interview', icon: '🎙' },
  { key: 'records', label: '访谈记录', path: '/survey/records', icon: '📋' },
  { key: 'manage', label: '问题管理', path: '/survey/manage', icon: '⚙' },
];

export default function SurveyLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const activeKey = SUB_NAV.find(n => pathname.startsWith(n.path))?.key || 'interview';

  return (
    <div style={{ minHeight: 'calc(100vh - 56px)' }}>
      {/* 子导航栏 */}
      <div style={{
        background: 'rgba(30,41,59,0.8)',
        borderBottom: '1px solid rgba(148,163,184,0.12)',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
      }}>
        {SUB_NAV.map(nav => (
          <button
            key={nav.key}
            onClick={() => router.push(nav.path)}
            style={{
              padding: '12px 20px',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: activeKey === nav.key ? 600 : 400,
              color: activeKey === nav.key ? '#a78bfa' : '#94a3b8',
              borderBottom: activeKey === nav.key ? '2px solid #a78bfa' : '2px solid transparent',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>{nav.icon}</span>
            {nav.label}
          </button>
        ))}
      </div>

      {/* 页面内容 */}
      {children}
    </div>
  );
}
