import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ['*.dev.coze.site'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    // 增大请求体大小限制，支持大文件（录音）上传
    proxyClientMaxBodySize: '100mb',
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
