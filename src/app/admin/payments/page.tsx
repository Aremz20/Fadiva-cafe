import Link from 'next/link';
import { fieldClass, PageHeader, Pager, PROVIDER_LABEL, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { buttonClass } from '@/components/ui/button';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { listTransactions, transactionSummary } from '@/server/admin/payments';
import { cleanQuery, parsePage, parsePaymentStatus, parseProvider, parseRange, parseSection } from '@/server/admin/params';
import { sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
const STATUSES: [string, string][] = [
  ['PAID', 'Paid'],
  ['PENDING', 'Pending'],
  ['INITIATED', 'Started'],
  ['FAILED', 'Failed'],
  ['ABANDONED', 'Abandoned'],
  ['AMOUNT_MISMATCH', 'Wrong amount'],
  ['REFUND_REQUESTED', 'Refund due'],
  ['REFUNDED', 'Refunded'],
];

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string; status?: string; section?: string; from?: string; to?: string; page?: string }>;
}) {
  const user = await requireStaff('/admin/payments');
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const filters = {
    provider: parseProvider(sp.provider),
    status: parsePaymentStatus(sp.status),
    section: parseSection(sp.section),
    ...parseRange(sp.from, sp.to),
  };
  const [rows, summary] = await Promise.all([
    listTransactions(user, filters, { take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    transactionSummary(user, filters),
  ]);
  const sections = manageableSections(user);

  return (
    <div>
      <PageHeader
        title="Payments"
        description={`${formatNaira(summary.receivedKobo)} received from ${summary.paidCount} payment${summary.paidCount === 1 ? '' : 's'}${
          summary.refundedKobo > 0 ? `, ${formatNaira(summary.refundedKobo)} refunded` : ''
        }`}
        actions={
          <a href={`/admin/payments/export?${cleanQuery(sp, { page: '' })}`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
            Export CSV
          </a>
        }
      />
      {user.role !== 'ADMIN' && (
        <p className="mb-4 text-sm text-muted">You see payments for orders made up only of items from your sections.</p>
      )}

      <form className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <select name="provider" defaultValue={sp.provider ?? ''} aria-label="Provider" className={fieldClass}>
          <option value="">All methods</option>
          {Object.entries(PROVIDER_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select name="status" defaultValue={sp.status ?? ''} aria-label="Status" className={fieldClass}>
          <option value="">Any status</option>
          {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {sections.length > 1 && (
          <select name="section" defaultValue={sp.section ?? ''} aria-label="Section" className={fieldClass}>
            <option value="">All sections</option>
            {sections.map((s) => <option key={s} value={s}>{SECTION_META[sectionSlug(s)].label}</option>)}
          </select>
        )}
        <input type="date" name="from" defaultValue={sp.from ?? ''} aria-label="From" className={fieldClass} />
        <input type="date" name="to" defaultValue={sp.to ?? ''} aria-label="To" className={fieldClass} />
        <button className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg">Filter</button>
      </form>

      <Table>
        <thead>
          <tr>
            <Th>Order</Th>
            <Th>Started</Th>
            <Th>Method</Th>
            <Th>Status</Th>
            <Th className="text-right">Asked for</Th>
            <Th className="text-right">Received</Th>
            <Th>Reference</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><Td colSpan={7} className="py-8 text-center text-muted">No payments match.</Td></tr>
          )}
          {rows.map((t) => (
            <tr key={t.id}>
              <Td>
                <Link href={`/admin/orders/${t.order.orderNumber}`} className="whitespace-nowrap font-medium hover:text-accent">{t.order.orderNumber}</Link>
              </Td>
              <Td label="Started" className="whitespace-nowrap text-muted">{formatBusiness(t.createdAt, 'd MMM HH:mm')}</Td>
              <Td label="Method">
                <span>
                  {PROVIDER_LABEL[t.provider]}
                  {t.environment === 'SANDBOX' && <span className="text-xs text-muted"> (test)</span>}
                </span>
              </Td>
              <Td label="Status"><StatusPill status={t.status} /></Td>
              <Td label="Asked for" className="text-right tabular-nums">{formatNaira(t.amountKobo)}</Td>
              <Td label="Received" className="text-right tabular-nums">{t.amountPaidKobo != null ? formatNaira(t.amountPaidKobo) : '–'}</Td>
              <Td label="Reference" className="break-all text-xs text-muted">{t.providerTransactionId ?? t.providerReference}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <Pager
        page={page}
        pageCount={Math.max(1, Math.ceil(summary.count / PAGE_SIZE))}
        href={(p) => `?${cleanQuery(sp, { page: String(p) })}`}
      />
    </div>
  );
}
