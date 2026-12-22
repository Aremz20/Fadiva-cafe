'use client';

import { MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { buttonClass } from '@/components/ui/button';

/** Re-reads the page on a timer while something is still going to change. Pauses in a background tab. */
export function AutoRefresh({ everySeconds, maxTimes }: { everySeconds: number; maxTimes: number }) {
  const router = useRouter();
  useEffect(() => {
    let times = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (++times > maxTimes) return clearInterval(timer);
      router.refresh();
    }, everySeconds * 1000);
    return () => clearInterval(timer);
  }, [router, everySeconds, maxTimes]);
  return null;
}

/**
 * Opens WhatsApp once, straight after checkout. The button stays for anyone
 * whose browser blocked it or who came back to this page.
 */
export function SendOnWhatsApp({ href, orderNumber, openNow }: { href: string; orderNumber: string; openNow: boolean }) {
  useEffect(() => {
    if (!openNow) return;
    const key = `fadiva-wa-${orderNumber}`;
    const timer = setTimeout(() => {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch {
        return; // can't remember that we did it, so leave it to the button
      }
      window.location.assign(href);
    }, 1200);
    return () => clearTimeout(timer);
  }, [href, orderNumber, openNow]);

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: 'lg', className: 'w-full sm:w-auto' })}>
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      Send order on WhatsApp
    </a>
  );
}
