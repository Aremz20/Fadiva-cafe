'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/report-error';

/** Last resort: the root layout itself failed, so no shared styles or components here. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => reportClientError(error), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#161513', color: '#f1efea', fontFamily: 'system-ui, sans-serif' }}>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
          <div>
            <h1 style={{ fontSize: 24 }}>Fadiva will be right back</h1>
            <p style={{ color: '#a59e92' }}>Something went wrong on our side. Please reload the page in a minute.</p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ color: '#fdd001' }}>Reload</a>
          </div>
        </main>
      </body>
    </html>
  );
}
