import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthToken } from '@/lib/auth';

// 不需要登录就能访问的 API 路径
const PUBLIC_API_PATHS = ['/api/auth'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 只拦截 API 请求，页面路由由前端弹窗控制
  if (!pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  // 公开 API 直接放行
  if (PUBLIC_API_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // 静态资源直接放行
  if (pathname.startsWith('/_next') || pathname.startsWith('/favicon')) {
    return NextResponse.next();
  }

  // 检查 auth token cookie
  const token = request.cookies.get('app-auth-token')?.value;

  if (!token || !(await verifyAuthToken(token))) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * 匹配所有路径，除了：
     * - _next/static (静态文件)
     * - _next/image (图片优化)
     * - favicon.ico
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
