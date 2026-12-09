import { NextResponse } from 'next/server';
import type { NextProxy } from 'next/server';

/**
 * Optional server-side page-view analytics for a self-hosted Umami instance.
 *
 * Opt-in: nothing is sent unless both UMAMI_URL (e.g. http://umami:3000) and
 * UMAMI_WEBSITE_ID are set. The visitor IP is forwarded only so Umami can
 * resolve a coarse location; it is never recorded as an event of its own.
 */
const UMAMI_URL = process.env.UMAMI_URL?.replace(/\/+$/, '');
const UMAMI_WEBSITE_ID = process.env.UMAMI_WEBSITE_ID;

export const proxy: NextProxy = (request, event) => {
  if (UMAMI_URL && UMAMI_WEBSITE_ID) {
    const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
    const pageView = fetch(`${UMAMI_URL}/api/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': request.headers.get('user-agent') || 'NAUTIKOS',
        ...(ip ? { 'x-forwarded-for': ip } : {}),
      },
      body: JSON.stringify({
        type: 'event',
        payload: {
          website: UMAMI_WEBSITE_ID,
          hostname: request.nextUrl.hostname,
          url: request.nextUrl.pathname,
          referrer: request.headers.get('referer') || '',
          language: request.headers.get('accept-language')?.split(',')[0] || '',
          title: 'NAUTIKOS',
        },
      }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
    event.waitUntil(pageView);
  }
  return NextResponse.next();
};

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|json)$).*)',
  ],
};
