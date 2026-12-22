import 'server-only';
import { manageableSections } from '@/lib/auth-helpers';
import { addBusinessDays, startOfBusinessDay } from '@/lib/business-time';
import { prisma } from '@/lib/prisma';
import { ownedOrders, visibleOrders, type Viewer } from './access';
import { revenueBySection, revenueTotal } from './sales';

export async function getDashboardData(viewer: Viewer) {
  const today = startOfBusinessDay();
  const week = addBusinessDays(today, -6); // today and the 6 days before it
  const month = addBusinessDays(today, -29);
  const scope = visibleOrders(viewer);
  const sections = manageableSections(viewer);

  const [todayRev, weekRev, monthRev, secToday, secWeek, secMonth, statusCounts, split, lowStock, attention, failedMessages] =
    await Promise.all([
      revenueTotal(viewer, { from: today }),
      revenueTotal(viewer, { from: week }),
      revenueTotal(viewer, { from: month }),
      revenueBySection(viewer, { from: today }),
      revenueBySection(viewer, { from: week }),
      revenueBySection(viewer, { from: month }),
      prisma.order.groupBy({ by: ['status'], where: scope, _count: true }),
      prisma.order.groupBy({
        by: ['fulfillmentType'],
        where: { AND: [scope, { paidAt: { gte: week } }] },
        _count: true,
      }),
      prisma.product.findMany({
        where: {
          trackInventory: true,
          section: { in: sections },
          stockOnHand: { lte: prisma.product.fields.lowStockThreshold },
        },
        select: { id: true, name: true, section: true, slug: true, stockOnHand: true, lowStockThreshold: true },
        orderBy: { stockOnHand: 'asc' },
        take: 50,
      }),
      prisma.order.count({ where: { AND: [ownedOrders(viewer), { attentionReason: { not: null } }] } }),
      viewer.role === 'ADMIN'
        ? prisma.notificationLog.count({ where: { status: 'FAILED', createdAt: { gte: week } } })
        : Promise.resolve(0),
    ]);

  const status = Object.fromEntries(statusCounts.map((s) => [s.status, s._count])) as Record<string, number>;
  const sum = (...keys: string[]) => keys.reduce((n, k) => n + (status[k] ?? 0), 0);

  return {
    revenue: { today: todayRev, week: weekRev, month: monthRev },
    sectionRevenue: sections.map((section, i) => ({
      section,
      today: secToday[i]!.kobo,
      week: secWeek[i]!.kobo,
      month: secMonth[i]!.kobo,
    })),
    toConfirm: sum('PENDING_CONFIRMATION'),
    pendingPayment: sum('PENDING_PAYMENT'),
    openOrders: sum('RECEIVED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP'),
    completedOrders: sum('COMPLETED'),
    cancelledOrders: sum('CANCELLED'),
    attention,
    failedMessages,
    fulfilment: {
      delivery: split.find((f) => f.fulfillmentType === 'DELIVERY')?._count ?? 0,
      pickup: split.find((f) => f.fulfillmentType === 'PICKUP')?._count ?? 0,
    },
    lowStock,
  };
}
