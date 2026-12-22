import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { PageHeader, Panel, StatCard, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { Textarea } from '@/components/ui/primitives';
import { requireStaff } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { isPaidStatus } from '@/lib/order-status';
import { getCustomer } from '@/server/admin/customers';
import { saveCustomerNote } from './actions';

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({ params }: { params: Promise<{ email: string }> }) {
  const user = await requireStaff('/admin/customers');
  const { email } = await params;
  let address: string;
  try {
    address = decodeURIComponent(email);
  } catch {
    notFound();
  }
  const customer = await getCustomer(user, address);
  if (!customer) notFound();

  const latest = customer.orders[0]!;
  const spent = customer.orders.filter((o) => isPaidStatus(o.status)).reduce((sum, o) => sum + o.amountKobo, 0);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={latest.customerName}
        description={[customer.email, latest.guestPhone].filter(Boolean).join(' · ')}
        actions={<Link href="/admin/customers" className="inline-flex min-h-10 items-center text-sm text-accent hover:underline">All customers</Link>}
      />
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Orders" value={String(customer.orders.length)} />
        <StatCard label={user.role === 'ADMIN' ? 'Spent' : 'Spent in your sections'} value={formatNaira(spent)} />
      </div>
      <Table>
        <thead>
          <tr>
            <Th>Order</Th>
            <Th>Placed</Th>
            <Th>Status</Th>
            <Th className="text-right">Amount</Th>
          </tr>
        </thead>
        <tbody>
          {customer.orders.map((o) => (
            <tr key={o.id}>
              <Td><Link href={`/admin/orders/${o.orderNumber}`} className="font-medium hover:text-accent">{o.orderNumber}</Link></Td>
              <Td label="Placed" className="text-muted">{formatBusiness(o.placedAt, 'd MMM yyyy, HH:mm')}</Td>
              <Td label="Status"><StatusPill status={o.status} /></Td>
              <Td label="Amount" className="text-right tabular-nums">{formatNaira(o.amountKobo)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Panel title="Staff note">
        <ActionForm action={saveCustomerNote} className="space-y-3">
          <input type="hidden" name="email" value={customer.email} />
          <Textarea name="note" rows={3} maxLength={2000} defaultValue={customer.note} aria-label="Staff note" placeholder="Only staff can see this" />
          <SubmitButton>Save note</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
