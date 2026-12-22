import { sentryOptions } from '@/lib/sentry';

// Loaded only when a DSN is set, so shoppers don't download it for nothing.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void import('@sentry/nextjs').then((Sentry) => Sentry.init(sentryOptions(dsn)));
}
