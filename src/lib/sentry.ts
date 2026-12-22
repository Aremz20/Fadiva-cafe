/**
 * Shared Sentry settings. Order links contain a private token and some errors
 * mention customers, so addresses are masked and request bodies, cookies and
 * user details never leave the site.
 */
export function maskPrivate(value: string): string {
  return value
    .replace(/(\/(?:order|checkout\/payment)\/)[A-Za-z0-9_-]{16,}/g, '$1[token]')
    .replace(/([?&](?:token|ref|email|order)=)[^&\s"']+/gi, '$1[hidden]')
    .replace(/[^\s@"'<>/=]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, '[email]');
}

function maskDeep<T>(value: T, depth = 0): T {
  if (typeof value === 'string') return maskPrivate(value) as T;
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => maskDeep(v, depth + 1)) as T;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v, depth + 1)])) as T;
}

export function sentryOptions(dsn: string) {
  return {
    dsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    beforeSend(event: any) {
      if (event.request) {
        event.request = { method: event.request.method, url: event.request.url };
      }
      delete event.user;
      return maskDeep(event);
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    beforeBreadcrumb(breadcrumb: any) {
      return maskDeep(breadcrumb);
    },
  };
}
