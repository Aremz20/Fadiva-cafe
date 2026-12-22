import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/cn';
import { formatNaira } from '@/lib/money';
import { ORDER_STATUS_LABEL } from '@/lib/order-status';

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

/**
 * On a phone each row becomes a small card. Give every <Td> a `label` and it is
 * shown beside the value there, in place of the hidden header row.
 */
export function Table({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn('admin-table rounded-lg border border-border bg-surface', wide && 'overflow-x-auto')}>
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn('border-b border-border px-3 py-2.5 text-left font-medium text-muted', className)}>
      {children}
    </th>
  );
}
export function Td({
  children,
  className,
  label,
  colSpan,
}: {
  children?: React.ReactNode;
  className?: string;
  label?: string;
  colSpan?: number;
}) {
  return (
    <td data-label={label} colSpan={colSpan} className={cn('border-b border-border/60 px-3 py-2.5 align-middle', className)}>
      {children}
    </td>
  );
}

export function Panel({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-lg border border-border bg-surface p-4', className)}>
      {title && <h2 className="mb-3 text-base normal-case tracking-normal">{title}</h2>}
      {children}
    </section>
  );
}

export function Pager({ page, pageCount, href }: { page: number; pageCount: number; href: (page: number) => string }) {
  if (pageCount <= 1) return null;
  const link = 'inline-flex min-h-10 items-center rounded-md border border-border px-3 hover:bg-surface-3';
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-sm">
      {page > 1 && <Link href={href(page - 1)} className={link}>Previous</Link>}
      <span className="text-muted">Page {page} of {pageCount}</span>
      {page < pageCount && <Link href={href(page + 1)} className={link}>Next</Link>}
    </nav>
  );
}

/** Shared look for filter fields and small inputs in the dashboard. */
export const fieldClass =
  'h-10 rounded-md border border-border bg-surface px-2.5 text-base focus-visible:border-accent sm:text-sm';

const STATUS_TONE: Record<string, string> = {
  PENDING_CONFIRMATION: 'bg-warning/15 text-warning',
  PENDING_PAYMENT: 'bg-warning/15 text-warning',
  RECEIVED: 'bg-accent/15 text-accent',
  PREPARING: 'bg-accent/15 text-accent',
  READY: 'bg-accent/15 text-accent',
  OUT_FOR_DELIVERY: 'bg-accent/15 text-accent',
  READY_FOR_PICKUP: 'bg-accent/15 text-accent',
  COMPLETED: 'bg-success/15 text-success',
  CANCELLED: 'bg-danger/15 text-danger',
  EXPIRED: 'bg-muted/15 text-muted',
  PAID: 'bg-success/15 text-success',
  AMOUNT_MISMATCH: 'bg-danger/15 text-danger',
  REFUND_REQUESTED: 'bg-warning/15 text-warning',
  FAILED: 'bg-danger/15 text-danger',
  ABANDONED: 'bg-muted/15 text-muted',
  INITIATED: 'bg-muted/15 text-muted',
  PENDING: 'bg-warning/15 text-warning',
  REFUNDED: 'bg-muted/15 text-muted',
  VOIDED: 'bg-muted/15 text-muted',
};

const STATUS_TEXT: Record<string, string> = {
  ...ORDER_STATUS_LABEL,
  AMOUNT_MISMATCH: 'Wrong amount',
  REFUND_REQUESTED: 'Refund due',
  INITIATED: 'Started',
  PAID: 'Paid',
  READY: 'Packed',
};
export const PROVIDER_LABEL: Record<string, string> = { OPAY: 'OPay', MONNIFY: 'Moniepoint', MANUAL: 'Bank transfer' };

export function sentence(value: string): string {
  const words = value.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        STATUS_TONE[status] ?? 'bg-muted/15 text-muted',
      )}
    >
      {STATUS_TEXT[status] ?? sentence(status)}
    </span>
  );
}
