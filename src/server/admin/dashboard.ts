import 'server-only';
import { startOfDay, subDays } from 'date-fns';
import { type OrderStatus, type Section } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/** Statuses that count as revenue-recognised (payment confirmed). */
export const PAID_STATUSES: OrderStatus[] = [
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
];

async function revenueBySection(since: Date) {
  const grouped = await prisma.orderItem.groupBy({
    by: ['section'],
    where: { order: { paidAt: { gte: since }, status: { in: PAID_STATUSES } } },
    _sum: { lineTotalKobo: true },
  });
  const map: Record<Section, number> = { SUPERMARKET: 0, CAFE: 0, RESTAURANT: 0 };
  for (const row of grouped) map[row.section] = row._sum.lineTotalKobo ?? 0;
  return map;
}

async function revenueTotal(since: Date) {
  const agg = await prisma.order.aggregate({
    where: { paidAt: { gte: since }, status: { in: PAID_STATUSES } },
    _sum: { totalKobo: true },
    _count: true,
  });
  return { totalKobo: agg._sum.totalKobo ?? 0, count: agg._count };
}

export async function getDashboardData() {
  const today = startOfDay(new Date());
  const weekAgo = subDays(today, 7);
  const monthAgo = subDays(today, 30);

  const [
    todayRev,
    weekRev,
    monthRev,
    sectionToday,
    sectionWeek,
    sectionMonth,
    statusCounts,
    fulfilmentSplit,
    lowStock,
    pendingPayment,
  ] = await Promise.all([
    revenueTotal(today),
    revenueTotal(weekAgo),
    revenueTotal(monthAgo),
    revenueBySection(today),
    revenueBySection(weekAgo),
    revenueBySection(monthAgo),
    prisma.order.groupBy({ by: ['status'], _count: true }),
    prisma.order.groupBy({
      by: ['fulfillmentType'],
      where: { paidAt: { gte: weekAgo } },
      _count: true,
    }),
    prisma.product.findMany({
      where: { trackInventory: true },
      select: { id: true, name: true, section: true, slug: true, stockOnHand: true, lowStockThreshold: true },
      orderBy: { stockOnHand: 'asc' },
    }),
    prisma.order.count({ where: { status: 'PENDING_PAYMENT' } }),
  ]);

  const statusMap = Object.fromEntries(statusCounts.map((s) => [s.status, s._count])) as Record<string, number>;
  const openOrders =
    (statusMap.RECEIVED ?? 0) +
    (statusMap.PREPARING ?? 0) +
    (statusMap.READY ?? 0) +
    (statusMap.OUT_FOR_DELIVERY ?? 0) +
    (statusMap.READY_FOR_PICKUP ?? 0);

  return {
    revenue: { today: todayRev, week: weekRev, month: monthRev },
    sectionRevenue: { today: sectionToday, week: sectionWeek, month: sectionMonth },
    statusMap,
    openOrders,
    completedOrders: statusMap.COMPLETED ?? 0,
    pendingPayment,
    fulfilment: {
      delivery: fulfilmentSplit.find((f) => f.fulfillmentType === 'DELIVERY')?._count ?? 0,
      pickup: fulfilmentSplit.find((f) => f.fulfillmentType === 'PICKUP')?._count ?? 0,
    },
    lowStock: lowStock.filter((p) => p.stockOnHand <= p.lowStockThreshold),
  };
}
