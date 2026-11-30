import { NextResponse, type NextRequest } from 'next/server';

/**
 * 요청마다 nonce를 만들어 Content-Security-Policy를 설정한다.
 * Next.js는 요청 헤더의 CSP에서 nonce를 읽어 자체 인라인 스크립트(RSC 페이로드)에 붙이고,
 * app/layout.tsx는 x-nonce 헤더로 테마 초기화 스크립트에 같은 nonce를 붙인다.
 */
export function buildContentSecurityPolicy(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // 'strict-dynamic': nonce가 붙은 Next.js 스크립트가 불러오는 청크를 허용. 개발 모드 HMR은 eval 필요
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // React style 속성과 next/font 인라인 스타일 때문에 'unsafe-inline' 유지 (스크립트 실행 경로 아님)
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildContentSecurityPolicy(nonce, process.env.NODE_ENV === 'development');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // HTML 문서 요청에만 적용. API, 정적 파일, 이미지 최적화, 라우터 prefetch는 제외
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|og.png|images/).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
