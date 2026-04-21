'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';

const NAV_ITEMS = [
  { href: '/', label: '技术图谱', icon: '◈', matchPrefixes: ['/'] },
  { href: '/capability-analysis', label: '能力分析', icon: '◉', matchPrefixes: ['/capability-analysis'] },
  { href: '/survey', label: '调研管理', icon: '◧', matchPrefixes: ['/survey', '/interview'] },
];

export function PortalNav() {
  const pathname = usePathname();
  const { authenticated, logout } = useAuth();

  const isActive = (item: typeof NAV_ITEMS[number]) => {
    if (item.href === '/') return pathname === '/';
    return item.matchPrefixes.some(prefix => pathname.startsWith(prefix));
  };

  return (
    <nav style={{
      display: 'flex',
      alignItems: 'center',
      height: '56px',
      padding: '0 24px',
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
        gap: '10px',
        marginRight: '40px',
        cursor: 'default',
      }}>
        <span style={{
          fontSize: '22px',
          fontWeight: 800,
          color: '#fff',
          letterSpacing: '1px',
        }}>
          天智院技术管理门户
        </span>
      </div>

      {/* Nav Links */}
      <div style={{
        display: 'flex',
        gap: '4px',
        flex: 1,
      }}>
        {NAV_ITEMS.map(item => {
          const active = isActive(item);

          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 18px',
                borderRadius: '8px',
                fontSize: '14px',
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
              <span style={{ fontSize: '16px' }}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </div>

      {/* 右侧：登出 + 版本号 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {authenticated && (
          <button
            onClick={logout}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: '1px solid rgba(255,255,255,0.3)',
              background: 'rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.8)',
              fontSize: 12,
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
        )}
        <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '12px' }}>v2.0.0</span>
      </div>
    </nav>
  );
}
