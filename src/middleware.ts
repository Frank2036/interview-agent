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

  // 检查 auth token cookie 是否存在
  // 注意：HMAC 签名验证在 /api/auth/session 端点（Node.js Runtime）中完成
  // middleware 运行在 Edge Runtime，仅做 cookie 存在性检查以保证兼容性
  const token = request.cookies.get('app-auth-token')?.value;

  if (!token) {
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
