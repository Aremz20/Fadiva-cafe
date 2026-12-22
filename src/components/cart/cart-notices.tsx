'use client';

import { X } from 'lucide-react';

export function CartNotices({ notices, onDismiss }: { notices: string[]; onDismiss: () => void }) {
  if (notices.length === 0) return null;
  return (
    <div role="status" className="flex items-start justify-between gap-3 rounded-card border border-warning/40 bg-warning/10 p-4 text-sm">
      <div>
        <p className="font-medium">Your cart has been updated</p>
        <ul className="mt-1 space-y-1 text-foreground/80">
          {notices.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-card hover:bg-surface-3"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
