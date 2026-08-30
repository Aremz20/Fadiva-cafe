'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

const STATUSES = [
  'PENDING_PAYMENT',
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
];

export function OrderFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(Array.from(params.entries()));
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete('page');
      router.replace(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  const field =
    'h-9 rounded-md border border-border bg-surface px-2 text-sm focus-visible:border-accent';

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <input
        className={field}
        placeholder="Search order / name / email"
        defaultValue={params.get('q') ?? ''}
        onKeyDown={(e) => {
          if (e.key === 'Enter') setParam('q', (e.target as HTMLInputElement).value);
        }}
      />
      <select className={field} value={params.get('status') ?? ''} onChange={(e) => setParam('status', e.target.value)}>
        <option value="">All statuses</option>
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, ' ').toLowerCase()}
          </option>
        ))}
      </select>
      <select className={field} value={params.get('section') ?? ''} onChange={(e) => setParam('section', e.target.value)}>
        <option value="">All sections</option>
        <option value="SUPERMARKET">Supermarket</option>
        <option value="CAFE">Café</option>
        <option value="RESTAURANT">Restaurant</option>
      </select>
      <select
        className={field}
        value={params.get('fulfillment') ?? ''}
        onChange={(e) => setParam('fulfillment', e.target.value)}
      >
        <option value="">Delivery &amp; pickup</option>
        <option value="DELIVERY">Delivery</option>
        <option value="PICKUP">Pickup</option>
      </select>
      <select className={field} value={params.get('payment') ?? ''} onChange={(e) => setParam('payment', e.target.value)}>
        <option value="">Any payment</option>
        <option value="OPAY">OPay</option>
        <option value="MONNIFY">Moniepoint</option>
      </select>
      <input
        type="date"
        className={field}
        value={params.get('from') ?? ''}
        onChange={(e) => setParam('from', e.target.value)}
        aria-label="From date"
      />
      <input
        type="date"
        className={field}
        value={params.get('to') ?? ''}
        onChange={(e) => setParam('to', e.target.value)}
        aria-label="To date"
      />
    </div>
  );
}
