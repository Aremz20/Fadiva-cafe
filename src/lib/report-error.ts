/** Send a browser error to Sentry when it is configured; otherwise just log it. */
export function reportClientError(error: unknown): void {
  console.error(error);
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
    void import('@sentry/nextjs').then((Sentry) => Sentry.captureException(error));
  }
}
