'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ExternalLink, LogOut, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { signOutAction } from '@/app/admin/actions';
import { LogoMark } from '@/components/brand/logo';
import { cn } from '@/lib/cn';
import type { AdminNavItem } from '@/server/admin/access';

export function AdminShell({
  nav,
  user,
  children,
}: {
  nav: AdminNavItem[];
  user: { name?: string | null; email?: string | null; role: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="theme-admin min-h-dvh bg-surface-2 text-foreground">
      <div className="flex">
        <aside
          className={cn(
            // `invisible` keeps the closed menu out of the keyboard's way on phones.
            'fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-y-auto border-r border-border bg-surface transition-transform lg:sticky lg:top-0 lg:visible lg:h-dvh lg:w-56 lg:shrink-0 lg:translate-x-0',
            open ? 'visible translate-x-0' : 'invisible -translate-x-full',
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border pl-5 pr-2">
            <Link href="/admin" className="flex items-center gap-2 text-accent" onClick={() => setOpen(false)}>
              <LogoMark className="h-6 w-6" />
              <span className="font-display text-lg font-semibold uppercase tracking-display text-foreground">Fadiva</span>
            </Link>
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface-3 lg:hidden"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex flex-col gap-0.5 p-3" aria-label="Dashboard">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center rounded-md px-3 text-sm font-medium lg:min-h-10',
                  isActive(item.href)
                    ? 'bg-accent/10 text-foreground shadow-[inset_3px_0_0_rgb(var(--accent))]'
                    : 'text-foreground/75 hover:bg-surface-3 hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <a href="/" target="_blank" rel="noopener" className="mt-auto flex min-h-11 items-center gap-2 border-t border-border px-6 text-sm text-muted hover:text-foreground">
            View the shop <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </aside>

        {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between border-b border-border bg-surface px-4 lg:justify-end lg:px-8">
            <button
              type="button"
              className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface-3 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
              aria-expanded={open}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/admin/account" className="min-w-0 rounded-md px-2 py-1 text-right text-sm hover:bg-surface-3">
                <span className="block truncate font-medium">{user.name ?? user.email}</span>
                <span className="block text-xs text-muted">{user.role === 'ADMIN' ? 'Administrator' : 'Staff'}</span>
              </Link>
              <form action={signOutAction}>
                <button type="submit" className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border px-3 text-sm hover:bg-surface-3">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Sign out</span>
                </button>
              </form>
            </div>
          </header>
          <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
