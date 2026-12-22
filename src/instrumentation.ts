import type { Instrumentation } from 'next';

/** Runs once when a server instance starts, before it handles any request. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Importing validates the environment. An unsafe production setup (mock
    // payments, placeholder secrets…) throws here and the server never starts.
    const { env, isProduction } = await import('./env');
    if (isProduction) {
      const missing = [
        !env.CRON_SECRET && 'CRON_SECRET (scheduled payment checks are off)',
        env.NOTIFICATIONS_EMAIL_DRIVER === 'console' && 'NOTIFICATIONS_EMAIL_DRIVER=resend (customers get no email)',
        !env.WHATSAPP_ORDER_NUMBER && 'WHATSAPP_ORDER_NUMBER (WhatsApp checkout is hidden)',
        env.STORAGE_DRIVER === 'local' && 'STORAGE_DRIVER=s3 (image uploads are off)',
      ].filter(Boolean);
      if (missing.length > 0) console.warn(`[startup] Not configured: ${missing.join('; ')}`);
    }
  }
  if (process.env.SENTRY_DSN) {
    const Sentry = await import('@sentry/nextjs');
    const { sentryOptions } = await import('./lib/sentry');
    Sentry.init(sentryOptions(process.env.SENTRY_DSN));
  }
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
};
