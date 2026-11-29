import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  ADMIN_BASE_PATH,
  ADMIN_COOKIE_NAME,
  isSameOriginRequest,
} from '@/lib/auth';

const BLOCKED_PATH_PREFIXES = ['/data', '/.env', '/.git', '/src'];
const BLOCKED_EXTENSIONS = ['.db', '.db-wal', '.db-shm', '.bak', '.sql', '.log'];

function applySecurityHeaders(
  response: NextResponse,
  isHttps: boolean
): NextResponse {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  if (isHttps) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }
  return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
  const proto = request.headers.get('x-forwarded-proto');
  const isLocalHost =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.');
  const isHttps = proto === 'https' || request.url.startsWith('https://');

  // Enforce HTTPS in production deployments (e.g. Render / Cloudflare)
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ALLOW_INSECURE_LOCAL_HTTP !== 'true' &&
    proto === 'http' &&
    !isLocalHost
  ) {
    const httpsUrl = new URL(request.url);
    httpsUrl.protocol = 'https:';
    return NextResponse.redirect(httpsUrl, 308);
  }

  // Block unintended exposure of database, config, env, source, or backup files
  const lower = pathname.toLowerCase();
  if (
    BLOCKED_PATH_PREFIXES.some((p) => lower === p || lower.startsWith(`${p}/`)) ||
    BLOCKED_EXTENSIONS.some((ext) => lower.endsWith(ext)) ||
    lower === '/uploads' ||
    lower === '/uploads/'
  ) {
    return applySecurityHeaders(
      new NextResponse('Not Found', { status: 404 }),
      isHttps
    );
  }

  // Strict CORS enforcement on /api/*
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    if (request.method === 'OPTIONS') {
      if (!origin || !isSameOriginRequest(request)) {
        return applySecurityHeaders(
          new NextResponse('Forbidden', { status: 403 }),
          isHttps
        );
      }
      const preflight = new NextResponse(null, { status: 204 });
      preflight.headers.set('Access-Control-Allow-Origin', origin);
      preflight.headers.set('Access-Control-Allow-Credentials', 'true');
      preflight.headers.set(
        'Access-Control-Allow-Methods',
        'GET, POST, PATCH, DELETE, OPTIONS'
      );
      preflight.headers.set(
        'Access-Control-Allow-Headers',
        'Content-Type, X-CSRF-Token'
      );
      return applySecurityHeaders(preflight, isHttps);
    }

    if (origin && !isSameOriginRequest(request)) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'CORS origin not allowed' }, { status: 403 }),
        isHttps
      );
    }
  }

  // Protect non-obvious admin portal pages (except login & PWA manifest/worker) before rendering
  if (
    pathname.startsWith(ADMIN_BASE_PATH) &&
    !pathname.startsWith(`${ADMIN_BASE_PATH}/login`) &&
    pathname !== `${ADMIN_BASE_PATH}/manifest.webmanifest` &&
    pathname !== `${ADMIN_BASE_PATH}/sw.js`
  ) {
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    if (!token || !token.includes('.')) {
      const loginUrl = new URL(`${ADMIN_BASE_PATH}/login`, request.url);
      return applySecurityHeaders(NextResponse.redirect(loginUrl), isHttps);
    }
  }

  const res = NextResponse.next();
  const origin = request.headers.get('origin');
  if (pathname.startsWith('/api/') && origin && isSameOriginRequest(request)) {
    res.headers.set('Access-Control-Allow-Origin', origin);
    res.headers.set('Access-Control-Allow-Credentials', 'true');
    res.headers.set('Vary', 'Origin');
  }
  return applySecurityHeaders(res, isHttps);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
