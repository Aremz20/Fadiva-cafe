import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Cormorant_Garamond, Inter } from 'next/font/google';
import './globals.css';

/**
 * Elegant serif display (small-caps letterspaced, per the printed Delight Menu)
 * paired with a clean sans for body text. Self-hosted by next/font at build.
 */
const display = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});
const sans = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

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
    <html lang="en-NG" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-dvh bg-surface text-foreground">{children}</body>
    </html>
  );
}
