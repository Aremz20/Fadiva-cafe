'use client';

import { useEffect } from 'react';
import { StatusPage } from '@/components/site/status-page';
import { Button, buttonClass } from '@/components/ui/button';
import { reportClientError } from '@/lib/report-error';

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportClientError(error), [error]);
  return (
    <StatusPage
      title="This page didn't load"
      text={`Try again. If it keeps happening, tell your developer${error.digest ? ` and quote ${error.digest}` : ''}.`}
    >
      <Button onClick={reset}>Try again</Button>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/admin" className={buttonClass({ variant: 'outline' })}>Dashboard</a>
    </StatusPage>
  );
}
