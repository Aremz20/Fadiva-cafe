import type { NextRequest } from 'next/server';
import { getStaffUser } from '@/lib/auth-helpers';
import { businessDayKey } from '@/lib/business-time';
import { csvResponse, toCsv } from '@/lib/csv';
import { koboToNaira } from '@/lib/money';
import { parseRange } from '@/server/admin/params';
import { reportPeriod, salesByProduct, salesOverTime } from '@/server/admin/reports';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getStaffUser();
  if (!user) return new Response('Please sign in.', { status: 401 });

  const sp = request.nextUrl.searchParams;
  const range = parseRange(sp.get('from'), sp.get('to'));
  const period = reportPeriod(range.from, range.to);
  const dates = `${businessDayKey(period.from)}-to-${businessDayKey(period.to)}`;

  if (sp.get('kind') === 'products') {
    const rows = await salesByProduct(user, period, 5000);
    return csvResponse(
      `fadiva-products-${dates}.csv`,
      toCsv(['section', 'product', 'units', 'item_sales_ngn'], rows.map((r) => [r.section.toLowerCase(), r.name, r.units, koboToNaira(r.kobo).toFixed(2)])),
    );
  }
  const rows = await salesOverTime(user, period);
  return csvResponse(
    `fadiva-sales-${dates}.csv`,
    toCsv(['date_lagos', 'paid_orders', 'sales_ngn'], rows.map((r) => [r.date, r.orders, koboToNaira(r.kobo).toFixed(2)])),
  );
}
