import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { fontVariables } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  title: {
    default: 'Fadiva — Supermarket, Café & Restaurant',
    template: '%s · Fadiva',
  },
  description:
    'Fadiva brings a supermarket, café and restaurant under one roof. Shop groceries, order fresh café items and full meals for delivery or pickup.',
  openGraph: { siteName: 'Fadiva', type: 'website', locale: 'en_NG' },
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#161513',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading the request makes every page render per request, which the CSP nonce
  // from middleware.ts needs: a page built ahead of time would have no nonce on
  // its scripts and the browser would refuse to run them.
  await headers();
  return (
    <html lang="en-NG" className={fontVariables}>
      <body className="min-h-dvh bg-surface text-foreground">{children}</body>
    </html>
  );
}
