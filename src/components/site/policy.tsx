import * as React from 'react';

/** Shared layout for the legal and help pages. */
export function PolicyPage({
  title,
  intro,
  updated,
  children,
}: {
  title: string;
  intro: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <article className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl leading-snug sm:text-3xl">{title}</h1>
        <p className="mt-3 text-muted">{intro}</p>
        {updated && <p className="mt-2 text-sm text-muted">Last updated {updated}</p>}
        <div className="policy mt-8">{children}</div>
      </div>
    </article>
  );
}

/**
 * A fact only the owner can supply. Shown openly, so nobody mistakes a gap for
 * a promise. Every use is listed in docs/PRODUCTION_READINESS.md; the launch
 * checklist requires all of them to be gone.
 */
export function OwnerToConfirm({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-dashed border-warning/60 bg-warning/10 px-1.5 py-0.5 text-warning" data-owner-review>
      To be confirmed by Fadiva: {children}
    </span>
  );
}
