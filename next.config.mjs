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
    // pdf-parse는 네이티브 모듈과 worker 파일을 쓰므로 번들에 넣지 않고 Node.js require로 불러온다
    serverComponentsExternalPackages: ['fast-xml-parser', 'pdf-parse', '@napi-rs/canvas'],
    // 한글 문자 코드표는 실행 중에 경로로 읽으므로 자동으로 배포 파일에 들어가지 않는다
    outputFileTracingIncludes: {
      '/api/upload': ['./node_modules/pdfjs-dist/cmaps/**/*'],
    },
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
