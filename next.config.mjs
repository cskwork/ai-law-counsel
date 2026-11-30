/**
 * 모든 응답에 붙는 정적 보안 헤더.
 * Content-Security-Policy는 요청마다 nonce가 필요하므로 middleware.ts에서 설정한다.
 */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 국가법령정보센터 API 호출을 위해 Node.js runtime 필수
  experimental: {
    serverComponentsExternalPackages: ['fast-xml-parser'],
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
