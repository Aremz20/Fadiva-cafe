import 'server-only';
import { eachDayOfInterval, format, startOfDay, subDays } from 'date-fns';
import { prisma } from '@/lib/prisma';
import { PAID_STATUSES } from './dashboard';

export async function salesOverTime(days = 14) {
  const start = startOfDay(subDays(new Date(), days - 1));
  const orders = await prisma.order.findMany({
    where: { paidAt: { gte: start }, status: { in: PAID_STATUSES } },
    select: { paidAt: true, totalKobo: true },
  });
  const buckets = new Map<string, number>();
  for (const d of eachDayOfInterval({ start, end: new Date() })) {
    buckets.set(format(d, 'yyyy-MM-dd'), 0);
  }
  for (const o of orders) {
    if (!o.paidAt) continue;
    const key = format(o.paidAt, 'yyyy-MM-dd');
    buckets.set(key, (buckets.get(key) ?? 0) + o.totalKobo);
  }
  return [...buckets.entries()].map(([date, kobo]) => ({
    date,
    label: format(new Date(date), 'd MMM'),
    naira: Math.round(kobo / 100),
  }));
}

export async function salesBySection(days = 30) {
  const start = startOfDay(subDays(new Date(), days));
  const grouped = await prisma.orderItem.groupBy({
    by: ['section'],
    where: { order: { paidAt: { gte: start }, status: { in: PAID_STATUSES } } },
    _sum: { lineTotalKobo: true },
    _count: true,
  });
  return grouped.map((g) => ({
    section: g.section,
    naira: Math.round((g._sum.lineTotalKobo ?? 0) / 100),
    items: g._count,
  }));
}

export async function salesByCategory(days = 30) {
  const start = startOfDay(subDays(new Date(), days));
  const items = await prisma.orderItem.findMany({
    where: { order: { paidAt: { gte: start }, status: { in: PAID_STATUSES } }, productId: { not: null } },
    select: { lineTotalKobo: true, product: { select: { category: { select: { name: true } }, section: true } } },
  });
  const map = new Map<string, number>();
  for (const it of items) {
    const name = it.product?.category.name ?? 'Uncategorised';
    map.set(name, (map.get(name) ?? 0) + it.lineTotalKobo);
  }
  return [...map.entries()]
    .map(([category, kobo]) => ({ category, naira: Math.round(kobo / 100) }))
    .sort((a, b) => b.naira - a.naira);
}
