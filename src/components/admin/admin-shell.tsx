'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Menu } from 'lucide-react';
import { useState } from 'react';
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

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  return (
    <div className="theme-admin min-h-dvh bg-surface-2 text-foreground">
      <div className="flex">
        {/* Sidebar */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-40 w-60 border-r border-border bg-surface transition-transform lg:static lg:translate-x-0',
            open ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="flex h-16 items-center gap-2 border-b border-border px-5 text-accent">
            <LogoMark className="h-6 w-6" />
            <span className="font-display text-lg font-semibold uppercase tracking-display text-foreground">
              Fadiva
            </span>
            <span className="ml-1 text-[0.6rem] uppercase tracking-widest text-muted">admin</span>
          </div>
          <nav className="flex flex-col gap-0.5 p-3">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  'rounded-md px-3 py-2 text-sm font-medium',
                  isActive(item.href)
                    ? 'bg-accent/10 text-accent'
                    : 'text-foreground/70 hover:bg-surface-3 hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        {open && (
          <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />
        )}

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between border-b border-border bg-surface px-4 lg:px-8">
            <button
              type="button"
              className="rounded-md p-2 hover:bg-surface-3 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-4">
              <div className="text-right text-sm">
                <div className="font-medium">{user.name ?? user.email}</div>
                <div className="text-xs text-muted">{user.role}</div>
              </div>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-3"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </form>
            </div>
          </header>
          <main className="flex-1 p-4 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
