import { type NextRequest } from 'next/server';
import { format } from 'date-fns';
import { type PaymentProviderKind, type PaymentStatus, type Section } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth-helpers';
import { koboToNaira } from '@/lib/money';
import { listTransactions } from '@/server/admin/payments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
    return new Response('Forbidden', { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const rows = await listTransactions(
    {
      provider: (sp.get('provider') as PaymentProviderKind) || undefined,
      status: (sp.get('status') as PaymentStatus) || undefined,
      section: (sp.get('section') as Section) || undefined,
      from: sp.get('from') ? new Date(sp.get('from')!) : undefined,
      to: sp.get('to') ? new Date(`${sp.get('to')}T23:59:59`) : undefined,
    },
    5000,
  );

  const header = [
    'created_at',
    'order_number',
    'order_status',
    'provider',
    'environment',
    'transaction_status',
    'amount_asked_ngn',
    'amount_paid_ngn',
    'currency',
    'provider_reference',
    'provider_transaction_id',
  ];
  const lines = [header.join(',')];
  for (const t of rows) {
    lines.push(
      [
        format(t.createdAt, 'yyyy-MM-dd HH:mm:ss'),
        t.order.orderNumber,
        t.order.status,
        t.provider,
        t.environment,
        t.status,
        koboToNaira(t.amountKobo).toFixed(2),
        t.amountPaidKobo != null ? koboToNaira(t.amountPaidKobo).toFixed(2) : '',
        t.currency,
        t.providerReference,
        t.providerTransactionId ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="fadiva-payments-${format(new Date(), 'yyyyMMdd-HHmm')}.csv"`,
    },
  });
}
