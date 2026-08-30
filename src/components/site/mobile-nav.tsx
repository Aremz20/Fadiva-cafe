'use client';

import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';

export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-card text-foreground/80 hover:bg-surface-3"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-charcoal-950/80" onClick={() => setOpen(false)}>
          <div
            className="absolute left-0 top-0 h-full w-72 border-r border-border bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="eyebrow">Menu</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-card hover:bg-surface-3"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-6 flex flex-col gap-1">
              {SECTION_SLUGS.map((slug) => (
                <Link
                  key={slug}
                  href={`/${slug}`}
                  onClick={() => setOpen(false)}
                  className="rounded-card px-3 py-3 text-sm font-medium text-foreground/90 hover:bg-surface-3"
                >
                  {SECTION_META[slug].label}
                  <span className="block text-xs font-normal text-muted">
                    {SECTION_META[slug].tagline}
                  </span>
                </Link>
              ))}
              <Link
                href="/track"
                onClick={() => setOpen(false)}
                className="mt-2 rounded-card px-3 py-3 text-sm font-medium text-foreground/90 hover:bg-surface-3"
              >
                Track order
              </Link>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
