import Link from 'next/link';
import { format } from 'date-fns';
import { type FulfillmentType, type OrderStatus, type PaymentProviderKind, type Section } from '@prisma/client';
import { OrderFilters } from '@/components/admin/order-filters';
import { PageHeader, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { formatNaira } from '@/lib/money';
import { listOrders } from '@/server/admin/orders';

export const dynamic = 'force-dynamic';

interface SP {
  status?: string;
  section?: string;
  fulfillment?: string;
  payment?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: string;
}

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;

  const { rows, page, pageCount, total } = await listOrders({
    status: (sp.status as OrderStatus) || undefined,
    section: (sp.section as Section) || undefined,
    fulfillmentType: (sp.fulfillment as FulfillmentType) || undefined,
    paymentMethod: (sp.payment as PaymentProviderKind) || undefined,
    q: sp.q || undefined,
    from: sp.from ? new Date(sp.from) : undefined,
    to: sp.to ? new Date(`${sp.to}T23:59:59`) : undefined,
    page: sp.page ? Number(sp.page) : 1,
  });

  const qs = (p: number) => {
    const next = new URLSearchParams(sp as Record<string, string>);
    next.set('page', String(p));
    return `?${next.toString()}`;
  };

  return (
    <div>
      <PageHeader title="Orders" description={`${total} order${total === 1 ? '' : 's'} match`} />
      <OrderFilters />

      <Table>
        <thead>
          <tr>
            <Th>Order</Th>
            <Th>Placed</Th>
            <Th>Customer</Th>
            <Th>Fulfilment</Th>
            <Th>Payment</Th>
            <Th>Status</Th>
            <Th className="text-right">Total</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <Td className="text-muted">No orders match these filters.</Td>
            </tr>
          )}
          {rows.map((o) => (
            <tr key={o.id}>
              <Td>
                <Link href={`/admin/orders/${o.orderNumber}`} className="font-medium hover:text-accent">
                  {o.orderNumber}
                </Link>
              </Td>
              <Td className="whitespace-nowrap text-muted">{format(o.placedAt, 'd MMM, HH:mm')}</Td>
              <Td>{o.customerName}</Td>
              <Td className="capitalize">{o.fulfillmentType.toLowerCase()}</Td>
              <Td>{o.paymentMethod ?? '—'}</Td>
              <Td>
                <StatusPill status={o.status} />
              </Td>
              <Td className="text-right tabular-nums">{formatNaira(o.totalKobo)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>

      {pageCount > 1 && (
        <div className="mt-4 flex items-center gap-2 text-sm">
          {page > 1 && (
            <Link href={qs(page - 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface-3">
              Previous
            </Link>
          )}
          <span className="text-muted">
            Page {page} of {pageCount}
          </span>
          {page < pageCount && (
            <Link href={qs(page + 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface-3">
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
