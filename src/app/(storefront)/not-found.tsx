import Link from 'next/link';
import { StatusPage } from '@/components/site/status-page';
import { buttonClass } from '@/components/ui/button';

export default function StorefrontNotFound() {
  return (
    <StatusPage title="We can't find that page" text="The link may be old, or the item may no longer be sold.">
      <Link href="/" className={buttonClass()}>Go to the home page</Link>
      <Link href="/track" className={buttonClass({ variant: 'outline' })}>Track an order</Link>
    </StatusPage>
  );
}
