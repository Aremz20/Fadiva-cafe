import Link from 'next/link';
import { format } from 'date-fns';
import { type PaymentProviderKind, type PaymentStatus, type Section } from '@prisma/client';
import { PageHeader, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { listTransactions, transactionSummary } from '@/server/admin/payments';

export const dynamic = 'force-dynamic';

interface SP {
  provider?: string;
  status?: string;
  section?: string;
  from?: string;
  to?: string;
}

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff();
  const sp = await searchParams;
  const filters = {
    provider: (sp.provider as PaymentProviderKind) || undefined,
    status: (sp.status as PaymentStatus) || undefined,
    section: (sp.section as Section) || undefined,
    from: sp.from ? new Date(sp.from) : undefined,
    to: sp.to ? new Date(`${sp.to}T23:59:59`) : undefined,
  };

  const [rows, summary] = await Promise.all([listTransactions(filters), transactionSummary(filters)]);
  const exportQs = new URLSearchParams(sp as Record<string, string>).toString();
  const field = 'h-9 rounded-md border border-border bg-surface px-2 text-sm';

  return (
    <div>
      <PageHeader
        title="Payments &amp; reconciliation"
        description={`${summary.paidCount} paid · ${formatNaira(summary.totalPaidKobo)} received`}
        actions={
          <Link
            href={`/admin/payments/export${exportQs ? `?${exportQs}` : ''}`}
            className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-surface-3"
            prefetch={false}
          >
            Export CSV
          </Link>
        }
      />

      <form className="mb-4 flex flex-wrap gap-2">
        <select name="provider" defaultValue={sp.provider ?? ''} className={field}>
          <option value="">All providers</option>
          <option value="OPAY">OPay</option>
          <option value="MONNIFY">Moniepoint</option>
        </select>
        <select name="status" defaultValue={sp.status ?? ''} className={field}>
          <option value="">Any status</option>
          {['INITIATED', 'PENDING', 'PAID', 'FAILED', 'ABANDONED', 'REFUND_REQUESTED', 'REFUNDED', 'VOIDED'].map((s) => (
            <option key={s} value={s}>
              {s.toLowerCase()}
            </option>
          ))}
        </select>
        <select name="section" defaultValue={sp.section ?? ''} className={field}>
          <option value="">All sections</option>
          <option value="SUPERMARKET">Supermarket</option>
          <option value="CAFE">Café</option>
          <option value="RESTAURANT">Restaurant</option>
        </select>
        <input type="date" name="from" defaultValue={sp.from ?? ''} className={field} />
        <input type="date" name="to" defaultValue={sp.to ?? ''} className={field} />
        <button className="h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-fg">Filter</button>
      </form>

      <Table>
        <thead>
          <tr>
            <Th>Created</Th>
            <Th>Order</Th>
            <Th>Provider</Th>
            <Th>Env</Th>
            <Th>Status</Th>
            <Th className="text-right">Asked</Th>
            <Th className="text-right">Paid</Th>
            <Th>Provider ref</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <Td className="whitespace-nowrap text-muted">{format(t.createdAt, 'd MMM HH:mm')}</Td>
              <Td>
                <Link href={`/admin/orders/${t.order.orderNumber}`} className="hover:text-accent">
                  {t.order.orderNumber}
                </Link>
              </Td>
              <Td>{t.provider}</Td>
              <Td className="text-xs text-muted">{t.environment}</Td>
              <Td>
                <StatusPill status={t.status} />
              </Td>
              <Td className="text-right tabular-nums">{formatNaira(t.amountKobo)}</Td>
              <Td className="text-right tabular-nums">{t.amountPaidKobo != null ? formatNaira(t.amountPaidKobo) : '—'}</Td>
              <Td className="max-w-[180px] truncate text-xs text-muted">{t.providerTransactionId ?? t.providerReference}</Td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <Td className="text-muted">No transactions match.</Td>
            </tr>
          )}
        </tbody>
      </Table>
    </div>
  );
}
