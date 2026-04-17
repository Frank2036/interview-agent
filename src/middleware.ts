import { NextRequest, NextResponse } from 'next/server';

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

  // 从 Authorization header 获取 token
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');

  if (!token) {
    return NextResponse.json({ error: '未登录', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
