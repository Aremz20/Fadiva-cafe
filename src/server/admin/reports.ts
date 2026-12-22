import 'server-only';
import { manageableSections } from '@/lib/auth-helpers';
import { addBusinessDays, businessDayKey, formatBusiness, startOfBusinessDay } from '@/lib/business-time';
import { prisma } from '@/lib/prisma';
import type { Viewer } from './access';
import { paidIn, type Period } from './sales';

export const MAX_REPORT_DAYS = 366;

/** Default: the last 30 Lagos days. Never more than a year, never backwards. */
export function reportPeriod(from?: Date, to?: Date): Required<Period> {
  const end = to ?? new Date(addBusinessDays(startOfBusinessDay(), 1).getTime() - 1);
  let start = from ?? addBusinessDays(startOfBusinessDay(end), -29);
  if (start > end) start = startOfBusinessDay(end);
  const earliest = addBusinessDays(startOfBusinessDay(end), -(MAX_REPORT_DAYS - 1));
  return { from: start < earliest ? earliest : start, to: end };
}

/** One bucket per Lagos day, empty days included. */
export async function salesOverTime(viewer: Viewer, period: Required<Period>) {
  const buckets = new Map<string, { label: string; kobo: number; orders: number }>();
  for (let d = startOfBusinessDay(period.from); d <= period.to; d = addBusinessDays(d, 1)) {
    buckets.set(businessDayKey(d), { label: formatBusiness(d, 'd MMM'), kobo: 0, orders: 0 });
  }

  const isAdmin = viewer.role === 'ADMIN';
  const sections = manageableSections(viewer);
  const orders = await prisma.order.findMany({
    where: isAdmin
      ? paidIn(period)
      : { AND: [paidIn(period), { items: { some: { section: { in: sections } } } }] },
    select: {
      paidAt: true,
      totalKobo: true,
      items: { where: { section: { in: sections } }, select: { lineTotalKobo: true } },
      transactions: {
        where: { status: 'REFUNDED', creditedAt: { not: null } },
        select: { refundedAmountKobo: true },
      },
    },
  });
  for (const o of orders) {
    const bucket = buckets.get(businessDayKey(o.paidAt!));
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.kobo += isAdmin
      ? o.totalKobo - o.transactions.reduce((n, t) => n + (t.refundedAmountKobo ?? 0), 0)
      : o.items.reduce((n, i) => n + i.lineTotalKobo, 0);
  }
  return [...buckets.entries()].map(([date, b]) => ({ date, ...b }));
}

export async function salesByProduct(viewer: Viewer, period: Period, take = 1000) {
  const rows = await prisma.orderItem.groupBy({
    by: ['section', 'nameSnapshot'],
    where: { section: { in: manageableSections(viewer) }, order: paidIn(period) },
    _sum: { lineTotalKobo: true, quantity: true },
    orderBy: { _sum: { lineTotalKobo: 'desc' } },
    take,
  });
  return rows.map((r) => ({
    section: r.section,
    name: r.nameSnapshot,
    units: r._sum.quantity ?? 0,
    kobo: r._sum.lineTotalKobo ?? 0,
  }));
}

export async function salesByCategory(viewer: Viewer, period: Period) {
  const sections = manageableSections(viewer);
  const items = await prisma.orderItem.findMany({
    where: { section: { in: sections }, order: paidIn(period) },
    select: { lineTotalKobo: true, section: true, product: { select: { category: { select: { name: true } } } } },
  });
  const map = new Map<string, { section: (typeof sections)[number]; category: string; kobo: number }>();
  for (const it of items) {
    const category = it.product?.category.name ?? 'No longer in the catalogue';
    // "Drinks" exists in both the supermarket and the café: keep them apart.
    const key = `${it.section}:${category}`;
    const row = map.get(key) ?? { section: it.section, category, kobo: 0 };
    row.kobo += it.lineTotalKobo;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.kobo - a.kobo);
}
