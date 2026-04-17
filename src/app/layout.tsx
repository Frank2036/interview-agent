import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/hooks/use-auth';

export const metadata: Metadata = {
  title: {
    default: '员工访谈调研系统',
    template: '%s | 员工访谈调研系统',
  },
  description: '员工访谈调研辅助工具，帮助高效开展员工访谈工作',
  keywords: ['员工访谈', '调研系统', '能力评估', '访谈纪要'],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
