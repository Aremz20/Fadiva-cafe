import type { NextRequest } from 'next/server';
import { getStaffUser } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { csvResponse, toCsv } from '@/lib/csv';
import { koboToNaira } from '@/lib/money';
import { listTransactions } from '@/server/admin/payments';
import { parsePaymentStatus, parseProvider, parseRange, parseSection } from '@/server/admin/params';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const naira = (kobo: number | null) => (kobo == null ? '' : koboToNaira(kobo).toFixed(2));

/** Section rules apply inside listTransactions(), exactly as on the page. */
export async function GET(request: NextRequest) {
  const user = await getStaffUser();
  if (!user) return new Response('Please sign in.', { status: 401 });

  const sp = request.nextUrl.searchParams;
  const rows = await listTransactions(
    user,
    {
      provider: parseProvider(sp.get('provider')),
      status: parsePaymentStatus(sp.get('status')),
      section: parseSection(sp.get('section')),
      ...parseRange(sp.get('from'), sp.get('to')),
    },
    { take: 5000 },
  );

  return csvResponse(
    `fadiva-payments-${formatBusiness(new Date(), 'yyyyMMdd-HHmm')}.csv`,
    toCsv(
      [
        'created_at_lagos', 'order_number', 'order_status', 'provider', 'environment', 'payment_status',
        'amount_asked_ngn', 'amount_paid_ngn', 'amount_refunded_ngn', 'paid_for_order', 'currency',
        'our_reference', 'provider_transaction_id', 'refund_reference',
      ],
      rows.map((t) => [
        formatBusiness(t.createdAt, 'yyyy-MM-dd HH:mm:ss'),
        t.order.orderNumber,
        t.order.status,
        t.provider,
        t.environment,
        t.status,
        naira(t.amountKobo),
        naira(t.amountPaidKobo),
        naira(t.refundedAmountKobo),
        t.creditedAt ? 'yes' : 'no',
        t.currency,
        t.providerReference,
        t.providerTransactionId ?? '',
        t.refundReference ?? '',
      ]),
    ),
  );
}
