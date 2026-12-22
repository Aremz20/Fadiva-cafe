import 'server-only';
import type { Prisma } from '@prisma/client';
import { manageableSections } from '@/lib/auth-helpers';
import { PAID_STATUSES } from '@/lib/order-status';
import { prisma } from '@/lib/prisma';
import type { Viewer } from './access';

/**
 * Revenue, defined once.
 *
 *  Admins  what customers paid for orders in the period (fees included),
 *          less refunds on those orders
 *  Staff   item revenue from their own sections only
 */
export interface Period {
  from: Date;
  to?: Date;
}

export const paidIn = (p: Period): Prisma.OrderWhereInput => ({
  paidAt: { gte: p.from, lte: p.to },
  status: { in: [...PAID_STATUSES] },
});

export async function revenueTotal(viewer: Viewer, period: Period): Promise<{ totalKobo: number; count: number }> {
  if (viewer.role === 'ADMIN') {
    const [orders, refunds] = await Promise.all([
      prisma.order.aggregate({ where: paidIn(period), _sum: { totalKobo: true }, _count: true }),
      prisma.paymentTransaction.aggregate({
        // Only the payment that paid for the order. Refunding an accidental
        // second charge was never revenue in the first place.
        where: { status: 'REFUNDED', creditedAt: { not: null }, order: paidIn(period) },
        _sum: { refundedAmountKobo: true },
      }),
    ]);
    return {
      totalKobo: (orders._sum.totalKobo ?? 0) - (refunds._sum.refundedAmountKobo ?? 0),
      count: orders._count,
    };
  }
  const sections = manageableSections(viewer);
  const [items, count] = await Promise.all([
    prisma.orderItem.aggregate({
      where: { section: { in: sections }, order: paidIn(period) },
      _sum: { lineTotalKobo: true },
    }),
    prisma.order.count({ where: { AND: [paidIn(period), { items: { some: { section: { in: sections } } } }] } }),
  ]);
  return { totalKobo: items._sum.lineTotalKobo ?? 0, count };
}

export async function revenueBySection(viewer: Viewer, period: Period) {
  const sections = manageableSections(viewer);
  const grouped = await prisma.orderItem.groupBy({
    by: ['section'],
    where: { section: { in: sections }, order: paidIn(period) },
    _sum: { lineTotalKobo: true, quantity: true },
  });
  return sections.map((section) => {
    const row = grouped.find((g) => g.section === section);
    return { section, kobo: row?._sum.lineTotalKobo ?? 0, units: row?._sum.quantity ?? 0 };
  });
}
