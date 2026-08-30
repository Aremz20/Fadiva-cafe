import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/cn';
import { formatNaira } from '@/lib/money';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  href,
}: {
  label: string;
  value: string;
  sub?: string;
  href?: string;
}) {
  const inner = (
    <div className="rounded-lg border border-border bg-surface p-4">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block transition-colors hover:border-accent">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function Money({ kobo }: { kobo: number }) {
  return <span className="tabular-nums">{formatNaira(kobo)}</span>;
}

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full min-w-[640px] text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th className={cn('border-b border-border px-3 py-2.5 text-left font-medium text-muted', className)}>
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn('border-b border-border/60 px-3 py-2.5 align-middle', className)}>{children}</td>;
}

const STATUS_TONE: Record<string, string> = {
  PENDING_PAYMENT: 'bg-warning/15 text-warning',
  RECEIVED: 'bg-accent/15 text-accent',
  PREPARING: 'bg-accent/15 text-accent',
  READY: 'bg-accent/15 text-accent',
  OUT_FOR_DELIVERY: 'bg-accent/15 text-accent',
  READY_FOR_PICKUP: 'bg-accent/15 text-accent',
  COMPLETED: 'bg-success/15 text-success',
  CANCELLED: 'bg-danger/15 text-danger',
  PAID: 'bg-success/15 text-success',
  FAILED: 'bg-danger/15 text-danger',
  ABANDONED: 'bg-muted/15 text-muted',
  INITIATED: 'bg-muted/15 text-muted',
  PENDING: 'bg-warning/15 text-warning',
  REFUNDED: 'bg-muted/15 text-muted',
  VOIDED: 'bg-muted/15 text-muted',
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        STATUS_TONE[status] ?? 'bg-muted/15 text-muted',
      )}
    >
      {status.replace(/_/g, ' ').toLowerCase()}
    </span>
  );
}
