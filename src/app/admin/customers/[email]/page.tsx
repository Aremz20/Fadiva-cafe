import Link from 'next/link';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { PageHeader, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/primitives';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { PAID_STATUSES } from '@/server/admin/dashboard';
import { getCustomer } from '@/server/admin/customers';
import { saveCustomerNote } from './actions';

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({ params }: { params: Promise<{ email: string }> }) {
  await requireStaff();
  const { email } = await params;
  const customer = await getCustomer(decodeURIComponent(email));
  if (!customer) notFound();

  const spend = customer.orders
    .filter((o) => PAID_STATUSES.includes(o.status))
    .reduce((sum, o) => sum + o.totalKobo, 0);
  const latest = customer.orders[0];

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={latest?.customerName ?? customer.email}
        description={customer.email}
        actions={
          <Link href="/admin/customers" className="text-sm text-accent hover:underline">
            All customers
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <div className="text-xs uppercase text-muted">Orders</div>
          <div className="mt-1 text-2xl font-semibold">{customer.orders.length}</div>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <div className="text-xs uppercase text-muted">Lifetime spend</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">{formatNaira(spend)}</div>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <div className="text-xs uppercase text-muted">Phone</div>
          <div className="mt-1">{latest?.guestPhone ?? '—'}</div>
        </div>
      </div>

      <form action={saveCustomerNote} className="rounded-lg border border-border bg-surface p-4">
        <input type="hidden" name="email" value={customer.email} />
        <label className="mb-1 block text-sm font-medium">Internal notes</label>
        <Textarea name="note" rows={3} defaultValue={customer.note} />
        <div className="mt-2">
          <Button type="submit" size="sm">
            Save note
          </Button>
        </div>
      </form>

      <div>
        <h2 className="mb-2 text-lg">Order history</h2>
        <Table>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Placed</Th>
              <Th>Fulfilment</Th>
              <Th>Status</Th>
              <Th className="text-right">Total</Th>
            </tr>
          </thead>
          <tbody>
            {customer.orders.map((o) => (
              <tr key={o.id}>
                <Td>
                  <Link href={`/admin/orders/${o.orderNumber}`} className="hover:text-accent">
                    {o.orderNumber}
                  </Link>
                </Td>
                <Td className="text-muted">{format(o.placedAt, 'd MMM yyyy')}</Td>
                <Td className="capitalize">{o.fulfillmentType.toLowerCase()}</Td>
                <Td>
                  <StatusPill status={o.status} />
                </Td>
                <Td className="text-right tabular-nums">{formatNaira(o.totalKobo)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
