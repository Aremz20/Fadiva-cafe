import type { NextRequest } from 'next/server';
import { getStaffUser } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { csvResponse, toCsv } from '@/lib/csv';
import { koboToNaira } from '@/lib/money';
import { orderFiltersFrom } from '@/server/admin/order-query';
import { listOrders } from '@/server/admin/orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ROWS = 5000;

export async function GET(request: NextRequest) {
  const user = await getStaffUser();
  if (!user) return new Response('Please sign in.', { status: 401 });

  const sp = request.nextUrl.searchParams;
  const { rows } = await listOrders(user, { ...orderFiltersFrom((k) => sp.get(k)), page: 1, pageSize: MAX_ROWS });
  const time = (d: Date | null) => (d ? formatBusiness(d, 'yyyy-MM-dd HH:mm') : '');

  return csvResponse(
    `fadiva-orders-${formatBusiness(new Date(), 'yyyyMMdd-HHmm')}.csv`,
    toCsv(
      ['order_number', 'placed_at_lagos', 'paid_at_lagos', 'channel', 'status', 'customer', 'fulfilment', 'payment', 'amount_ngn', 'amount_covers'],
      rows.map((o) => [
        o.orderNumber,
        time(o.placedAt),
        time(o.paidAt),
        o.channel.toLowerCase(),
        o.status.toLowerCase(),
        o.customerName,
        o.fulfillmentType.toLowerCase(),
        o.paymentMethod?.toLowerCase() ?? '',
        koboToNaira(o.amountKobo).toFixed(2),
        o.whole ? 'whole order' : 'your sections only',
      ]),
    ),
  );
}
