'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV_ITEMS = [
  { href: '/', label: '技术图谱', icon: '◈' },
  { href: '/gap-analysis', label: '缺口分析', icon: '◈' },
  { href: '/interview', label: '访谈调研', icon: '◉' },
  { href: '/interview/records', label: '访谈记录', icon: '◧' },
  { href: '/interview/manage', label: '问题管理', icon: '▦' },
];

export function PortalNav() {
  const pathname = usePathname();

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
          const isActive = item.href === '/'
            ? pathname === '/'
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: isActive ? 600 : 400,
                color: isActive ? '#fff' : 'rgba(255,255,255,0.75)',
                background: isActive ? 'rgba(255,255,255,0.2)' : 'transparent',
                textDecoration: 'none',
                transition: 'all 0.2s',
                border: isActive ? '1px solid rgba(255,255,255,0.3)' : '1px solid transparent',
              }}
              onMouseEnter={e => {
                if (!isActive) {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                  e.currentTarget.style.color = '#fff';
                }
              }}
              onMouseLeave={e => {
                if (!isActive) {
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

      {/* 右侧预留 */}
      <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: '12px' }}>
        v1.2.0
      </div>
    </nav>
  );
}
