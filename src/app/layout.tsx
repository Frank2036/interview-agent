import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/hooks/use-auth';
import { PortalNav } from '@/components/portal-nav';

export const metadata: Metadata = {
  title: {
    default: '天智院技术管理门户',
    template: '%s | 天智院技术管理门户',
  },
  description: '技术能力全景可视化，员工能力评估与知识管理平台',
  keywords: ['技术图谱', '能力评估', '员工访谈', '知识管理'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased" style={{ margin: 0, padding: 0 }} suppressHydrationWarning>
        <AuthProvider>
          <PortalNav />
          <main>{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
