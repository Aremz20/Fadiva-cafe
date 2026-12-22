import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { StatusPage } from '@/components/site/status-page';
import { buttonClass } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <StatusPage title="We can't find that page" text="The link may be old, or the item may no longer be sold.">
          <Link href="/" className={buttonClass()}>Go to the home page</Link>
          <Link href="/track" className={buttonClass({ variant: 'outline' })}>Track an order</Link>
        </StatusPage>
      </main>
      <SiteFooter />
    </div>
  );
}
