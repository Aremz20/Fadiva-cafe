import Link from 'next/link';
import { AlertTriangle, MessageCircle } from 'lucide-react';
import { OrderFilters } from '@/components/admin/order-filters';
import { PageHeader, Pager, PROVIDER_LABEL, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { buttonClass } from '@/components/ui/button';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { orderFiltersFrom } from '@/server/admin/order-query';
import { listOrders } from '@/server/admin/orders';
import { cleanQuery } from '@/server/admin/params';
import { sectionSlug } from '@/server/catalog';
import { maintainInBackground } from '@/server/maintenance';

export const dynamic = 'force-dynamic';

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireStaff('/admin/orders');
  const sp = await searchParams;
  maintainInBackground();

  const { rows, page, pageCount, total } = await listOrders(
    user,
    orderFiltersFrom((key) => (typeof sp[key] === 'string' ? (sp[key] as string) : null)),
  );
  const someHidden = rows.some((o) => !o.whole);

  return (
    <div>
      <PageHeader
        title="Orders"
        description={`${total} order${total === 1 ? '' : 's'}`}
        actions={
          <a href={`/admin/orders/export?${cleanQuery(sp, { page: '' })}`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
            Export CSV
          </a>
        }
      />
      <OrderFilters
        sections={manageableSections(user).map((s) => ({ value: s, label: SECTION_META[sectionSlug(s)].label }))}
      />

      <Table>
        <thead>
          <tr>
            <Th>Order</Th>
            <Th>Placed</Th>
            <Th>Customer</Th>
            <Th>How</Th>
            <Th>Payment</Th>
            <Th>Status</Th>
            <Th className="text-right">Total</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <Td colSpan={7} className="py-8 text-center text-muted">No orders match.</Td>
            </tr>
          )}
          {rows.map((o) => (
            <tr key={o.id}>
              <Td>
                <span className="flex items-center gap-2">
                  <Link href={`/admin/orders/${o.orderNumber}`} className="whitespace-nowrap font-medium hover:text-accent">
                    {o.orderNumber}
                  </Link>
                  {o.channel === 'WHATSAPP' && <MessageCircle className="h-4 w-4 text-success" aria-label="WhatsApp order" />}
                  {o.attentionReason && o.whole && <AlertTriangle className="h-4 w-4 text-danger" aria-label="Needs attention" />}
                </span>
              </Td>
              <Td label="Placed" className="whitespace-nowrap text-muted">{formatBusiness(o.placedAt, 'd MMM, HH:mm')}</Td>
              <Td label="Customer">{o.customerName}</Td>
              <Td label="How">{o.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}</Td>
              <Td label="Payment">{o.paymentMethod ? PROVIDER_LABEL[o.paymentMethod] : '–'}</Td>
              <Td label="Status"><StatusPill status={o.status} /></Td>
              <Td label={o.whole ? 'Total' : 'Your items'} className="text-right tabular-nums">
                {formatNaira(o.amountKobo)}
                {!o.whole && <span className="text-muted">*</span>}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {someHidden && <p className="mt-2 text-xs text-muted">* Only the items from your sections are counted.</p>}
      <Pager page={page} pageCount={pageCount} href={(p) => `?${cleanQuery(sp, { page: String(p) })}`} />
    </div>
  );
}
