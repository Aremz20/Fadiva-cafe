'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { fieldClass } from '@/components/admin/ui';
import { ORDER_STATUS_LABEL, ORDER_STATUSES } from '@/lib/order-status';

export function OrderFilters({ sections }: { sections: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    router.replace(`${pathname}?${next.toString()}`);
  }
  const select = (key: string, label: string, options: [string, string][]) => (
    <select
      aria-label={label}
      className={`${fieldClass} w-full sm:w-auto`}
      value={params.get(key) ?? ''}
      onChange={(e) => setParam(key, e.target.value)}
    >
      <option value="">{label}</option>
      {options.map(([value, text]) => (
        <option key={value} value={value}>{text}</option>
      ))}
    </select>
  );

  return (
    <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <form
        className="col-span-2"
        onSubmit={(e) => {
          e.preventDefault();
          setParam('q', String(new FormData(e.currentTarget).get('q') ?? '').trim());
        }}
      >
        <input
          type="search"
          name="q"
          aria-label="Search orders"
          className={`${fieldClass} w-full sm:w-64`}
          placeholder="Order number, name, phone"
          defaultValue={params.get('q') ?? ''}
        />
      </form>
      {select('status', 'Any status', ORDER_STATUSES.map((s) => [s, ORDER_STATUS_LABEL[s]]))}
      {select('channel', 'Online and WhatsApp', [['ONLINE', 'Online'], ['WHATSAPP', 'WhatsApp']])}
      {sections.length > 1 && select('section', 'All sections', sections.map((s) => [s.value, s.label]))}
      {select('fulfillment', 'Delivery and pickup', [['DELIVERY', 'Delivery'], ['PICKUP', 'Pickup']])}
      {select('payment', 'Any payment', [['OPAY', 'OPay'], ['MONNIFY', 'Moniepoint'], ['MANUAL', 'Bank transfer']])}
      <label className="col-span-2 grid grid-cols-2 items-center gap-2 text-sm text-muted sm:flex">
        <span className="pl-1 sm:pl-0">From</span>
        <input type="date" className={`${fieldClass} w-full min-w-0 sm:w-auto`} value={params.get('from') ?? ''} onChange={(e) => setParam('from', e.target.value)} />
      </label>
      <label className="col-span-2 grid grid-cols-2 items-center gap-2 text-sm text-muted sm:flex">
        <span className="pl-1 sm:pl-0">To</span>
        <input type="date" className={`${fieldClass} w-full min-w-0 sm:w-auto`} value={params.get('to') ?? ''} onChange={(e) => setParam('to', e.target.value)} />
      </label>
      {params.size > 0 && (
        <button type="button" className="h-10 px-2 text-left text-sm text-accent hover:underline" onClick={() => router.replace(pathname)}>
          Clear filters
        </button>
      )}
    </div>
  );
}
