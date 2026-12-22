'use client';

import { useEffect } from 'react';
import { StatusPage } from '@/components/site/status-page';
import { Button, buttonClass } from '@/components/ui/button';
import { reportClientError } from '@/lib/report-error';

export default function StorefrontError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportClientError(error), [error]);
  return (
    <StatusPage title="Something went wrong" text="It's us, not you. Your cart is safe. Please try again in a moment.">
      <Button onClick={reset}>Try again</Button>
      {/* A full page load on purpose: it also recovers from a broken client state. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className={buttonClass({ variant: 'outline' })}>Go to the home page</a>
    </StatusPage>
  );
}
