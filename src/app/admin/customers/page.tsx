import Link from 'next/link';
import { format } from 'date-fns';
import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { listCustomers } from '@/server/admin/customers';

export const dynamic = 'force-dynamic';

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaff();
  const { q } = await searchParams;
  const customers = await listCustomers(q);

  return (
    <div>
      <PageHeader
        title="Customers"
        description={`${customers.length} shown — grouped by the email used at checkout (guest orders)`}
      />
      <form className="mb-4">
        <input
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search name, email or phone"
          className="h-9 w-72 rounded-md border border-border bg-surface px-2 text-sm"
        />
      </form>
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Email</Th>
            <Th>Phone</Th>
            <Th className="text-right">Orders</Th>
            <Th className="text-right">Lifetime spend</Th>
            <Th>Last order</Th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr key={c.email}>
              <Td>
                <Link href={`/admin/customers/${encodeURIComponent(c.email)}`} className="font-medium hover:text-accent">
                  {c.name}
                </Link>
              </Td>
              <Td className="text-muted">{c.email}</Td>
              <Td className="text-muted">{c.phone ?? '—'}</Td>
              <Td className="text-right tabular-nums">{c.orderCount}</Td>
              <Td className="text-right tabular-nums">{formatNaira(c.lifetimeSpendKobo)}</Td>
              <Td className="text-muted">{format(c.lastOrderAt, 'd MMM yyyy')}</Td>
            </tr>
          ))}
          {customers.length === 0 && (
            <tr>
              <Td className="text-muted">No orders yet.</Td>
            </tr>
          )}
        </tbody>
      </Table>
    </div>
  );
}
