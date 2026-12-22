import Link from 'next/link';
import { fieldClass, PageHeader, Pager, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { listCustomers } from '@/server/admin/customers';
import { cleanQuery, parsePage, parseSearch } from '@/server/admin/params';

export const dynamic = 'force-dynamic';

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requireStaff('/admin/customers');
  const sp = await searchParams;
  const { rows, total, page, pageCount } = await listCustomers(user, parseSearch(sp.q), parsePage(sp.page));
  const isAdmin = user.role === 'ADMIN';

  return (
    <div>
      <PageHeader title="Customers" description={`${total} customer${total === 1 ? '' : 's'}, grouped by the email used at checkout`} />
      <form className="mb-4 flex gap-2">
        <input type="search" name="q" defaultValue={sp.q ?? ''} placeholder="Name, email or phone" aria-label="Search customers" className={`${fieldClass} w-full sm:w-72`} />
        <button className="h-10 rounded-md border border-border bg-surface px-3 text-sm hover:bg-surface-3">Search</button>
      </form>
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Email</Th>
            <Th>Phone</Th>
            <Th className="text-right">Orders</Th>
            <Th className="text-right">{isAdmin ? 'Spent' : 'Spent in your sections'}</Th>
            <Th>Last order</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><Td colSpan={6} className="py-8 text-center text-muted">{sp.q ? 'No customers match.' : 'No orders yet.'}</Td></tr>
          )}
          {rows.map((c) => (
            <tr key={c.email}>
              <Td>
                <Link href={`/admin/customers/${encodeURIComponent(c.email)}`} className="font-medium hover:text-accent">{c.name}</Link>
              </Td>
              <Td label="Email" className="break-all text-muted">{c.email}</Td>
              <Td label="Phone" className="text-muted">{c.phone ?? '–'}</Td>
              <Td label="Orders" className="text-right tabular-nums">{c.orderCount}</Td>
              <Td label="Spent" className="text-right tabular-nums">{formatNaira(c.spendKobo)}</Td>
              <Td label="Last order" className="text-muted">{formatBusiness(c.lastOrderAt, 'd MMM yyyy')}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager page={page} pageCount={pageCount} href={(p) => `?${cleanQuery(sp, { page: String(p) })}`} />
    </div>
  );
}
