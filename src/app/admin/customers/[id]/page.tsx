import Link from 'next/link';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { PageHeader, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/primitives';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { saveCustomerNote } from './actions';

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const customer = await prisma.user.findUnique({
    where: { id },
    include: {
      orders: { orderBy: { placedAt: 'desc' }, take: 50 },
      addresses: true,
    },
  });
  if (!customer || customer.role !== 'CUSTOMER') notFound();

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={customer.name ?? customer.email ?? 'Customer'}
        description={customer.email ?? undefined}
        actions={
          <Link href="/admin/customers" className="text-sm text-accent hover:underline">
            All customers
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <h2 className="mb-2 font-medium">Contact</h2>
          <p>{customer.phone ?? 'No phone'}</p>
          <p className="text-muted">Joined {format(customer.createdAt, 'd MMM yyyy')}</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <h2 className="mb-2 font-medium">Saved addresses</h2>
          {customer.addresses.length === 0 && <p className="text-muted">None</p>}
          {customer.addresses.map((a) => (
            <p key={a.id} className="text-muted">
              {a.line1}, {a.city}
            </p>
          ))}
        </div>
      </div>

      <form action={saveCustomerNote} className="rounded-lg border border-border bg-surface p-4">
        <input type="hidden" name="id" value={customer.id} />
        <label className="mb-1 block text-sm font-medium">Internal notes</label>
        <Textarea name="adminNotes" rows={3} defaultValue={customer.adminNotes ?? ''} />
        <div className="mt-2">
          <Button type="submit" size="sm">
            Save note
          </Button>
        </div>
      </form>

      <div>
        <h2 className="mb-2 text-lg">Orders</h2>
        <Table>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Placed</Th>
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
