'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ARMS, DELIGHT_SECTIONS, SECTION_META } from '@/lib/sections';

const MORE = [
  { href: '/track', label: 'Track order' },
  { href: '/delivery', label: 'Delivery and pickup' },
  { href: '/contact', label: 'Contact us' },
];

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    panel.current?.querySelector<HTMLElement>('button, a')?.focus();
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key !== 'Tab') return;
      // Keep the keyboard inside the menu while it covers the page.
      const items = panel.current?.querySelectorAll<HTMLElement>('button, a') ?? [];
      const [first, last] = [items[0], items[items.length - 1]];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      button?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="md:hidden">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-card text-foreground/80 hover:bg-surface-3"
        aria-label="Open menu"
        aria-expanded={open}
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Rendered on <body>: the header's blur would otherwise trap this
          "full screen" layer inside the 64px header. */}
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black/60" onClick={close}>
            <div
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute left-0 top-0 h-full w-80 max-w-[85vw] overflow-y-auto border-r border-border bg-surface p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-black">Menu</span>
                <button
                  type="button"
                  onClick={close}
                  className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-card hover:bg-surface-3"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-4 flex flex-col gap-1" aria-label="Main">
                <ArmLink href="/supermarket" name={ARMS.supermarket.name} note={ARMS.supermarket.slogan} onClick={close} />
                <ArmLink href="/delight" name={ARMS.delight.name} note={ARMS.delight.slogan} onClick={close} />
                <div className="ml-3 flex flex-col border-l-2 border-brand pl-2">
                  {DELIGHT_SECTIONS.map((slug) => (
                    <Link key={slug} href={`/${slug}`} onClick={close} className="flex min-h-11 items-center rounded-card px-3 hover:bg-surface-3">
                      {SECTION_META[slug].label}
                    </Link>
                  ))}
                </div>
                <hr className="my-3 border-border" />
                {MORE.map((l) => (
                  <Link key={l.href} href={l.href} onClick={close} className="rounded-card px-3 py-3 text-foreground/90 hover:bg-surface-3">
                    {l.label}
                  </Link>
                ))}
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function ArmLink({ href, name, note, onClick }: { href: string; name: string; note: string; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="rounded-card px-3 py-2.5 font-semibold hover:bg-surface-3">
      {name}
      <span className="block text-sm font-normal text-muted">{note}</span>
    </Link>
  );
}
