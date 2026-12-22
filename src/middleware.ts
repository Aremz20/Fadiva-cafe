import NextAuth from 'next-auth';
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { authConfig } from '@/auth.config';
import { contentSecurityPolicy } from '@/lib/csp';

/**
 * Two jobs on every page request:
 *  1. a per-request Content-Security-Policy nonce (Next.js picks it up from the
 *     request header and puts it on its own scripts);
 *  2. a first gate on /admin. It only reads the signed cookie. The real checks
 *     (account still active, role, sections) run in every page and action.
 */
const { auth } = NextAuth(authConfig);

function withSecurityHeaders(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === 'development',
    https: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
    imageHost: process.env.S3_PUBLIC_HOST,
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

const adminGate = auth((request) => {
  const role = request.auth?.user?.role;
  if (role !== 'ADMIN' && role !== 'STAFF') {
    const login = new URL('/login', request.nextUrl.origin);
    login.searchParams.set('callbackUrl', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return withSecurityHeaders(request);
});

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  if (request.nextUrl.pathname.startsWith('/admin')) {
    return (adminGate as unknown as (r: NextRequest, e: NextFetchEvent) => Promise<Response>)(request, event);
  }
  return withSecurityHeaders(request);
}

export const config = {
  matcher: [
    // Pages only: static files, images and API routes (webhooks!) skip this.
    '/((?!api/|_next/static|_next/image|uploads/|images/|icon.svg|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
