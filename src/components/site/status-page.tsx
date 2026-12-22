import * as React from 'react';

/** One look for "not found" and "something broke", on the shop and in the dashboard. */
export function StatusPage({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-xl leading-snug sm:text-2xl">{title}</h1>
        <p className="mt-3 text-muted">{text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </div>
  );
}
