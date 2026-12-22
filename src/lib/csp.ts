/**
 * Content-Security-Policy for every page. Scripts run only with this request's
 * nonce (or when loaded by one that did), so an injected <script> does nothing.
 * Styles allow inline because React writes style="" attributes.
 */
export function contentSecurityPolicy(opts: {
  nonce: string;
  dev: boolean;
  /** Served over https (production). Plain-http localhost must not be upgraded. */
  https?: boolean;
  imageHost?: string;
  sentryDsn?: string;
}): string {
  const image = opts.imageHost && /^[a-z0-9.-]+$/i.test(opts.imageHost) ? ` https://${opts.imageHost}` : '';
  let sentry = '';
  try {
    sentry = opts.sentryDsn ? ` ${new URL(opts.sentryDsn).origin}` : '';
  } catch {
    // a malformed DSN just means no Sentry
  }
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${opts.nonce}' 'strict-dynamic'${opts.dev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:${image}`,
    `font-src 'self'`,
    `connect-src 'self'${sentry}${opts.dev ? ' ws: wss:' : ''}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...(opts.https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
