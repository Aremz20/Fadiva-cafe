import 'server-only';
import { Prisma, type Section } from '@prisma/client';
import { manageableSections } from '@/lib/auth-helpers';
import { PAID_STATUSES } from '@/lib/order-status';
import { prisma } from '@/lib/prisma';
import { visibleOrders, type Viewer } from './access';

/**
 * Fadiva customers are guests, so there are no User rows for them. A "customer"
 * is every order placed with the same checkout email. Staff only see customers
 * who bought from their sections, and only what was spent there.
 */
export interface CustomerSummary {
  email: string;
  name: string;
  phone: string | null;
  orderCount: number;
  spendKobo: number;
  lastOrderAt: Date;
}

const PAGE_SIZE = 50;

export async function listCustomers(viewer: Viewer, query?: string, page = 1) {
  const sections = manageableSections(viewer);
  if (sections.length === 0) return { rows: [] as CustomerSummary[], total: 0, pageCount: 1, page: 1 };

  const isAdmin = viewer.role === 'ADMIN';
  const paid = Prisma.join(PAID_STATUSES.map((s) => Prisma.sql`${s}::"OrderStatus"`));
  const mine = Prisma.join(sections.map((s) => Prisma.sql`${s}::"Section"`));
  const scope = isAdmin
    ? Prisma.sql`TRUE`
    : Prisma.sql`EXISTS (SELECT 1 FROM "OrderItem" i WHERE i."orderId" = o."id" AND i."section" IN (${mine}))`;
  const spend = isAdmin
    ? Prisma.sql`o."totalKobo"`
    : Prisma.sql`(SELECT COALESCE(SUM(i."lineTotalKobo"), 0) FROM "OrderItem" i WHERE i."orderId" = o."id" AND i."section" IN (${mine}))`;
  const pattern = query ? `%${query.replace(/[\\%_]/g, '\\$&')}%` : null;
  const search = pattern
    ? Prisma.sql`(o."guestEmail" ILIKE ${pattern} OR o."customerName" ILIKE ${pattern} OR o."guestPhone" LIKE ${pattern})`
    : Prisma.sql`TRUE`;

  const rows = await prisma.$queryRaw<
    { email: string; name: string; phone: string | null; orders: bigint; spend: bigint | null; last: Date; total: bigint }[]
  >`
    SELECT lower(o."guestEmail") AS email,
           (array_agg(o."customerName" ORDER BY o."placedAt" DESC))[1] AS name,
           (array_agg(o."guestPhone" ORDER BY o."placedAt" DESC))[1] AS phone,
           COUNT(*) AS orders,
           SUM(CASE WHEN o."status" IN (${paid}) THEN ${spend} ELSE 0 END)::bigint AS spend,
           MAX(o."placedAt") AS last,
           COUNT(*) OVER () AS total
    FROM "Order" o
    WHERE o."guestEmail" IS NOT NULL AND ${scope} AND ${search}
    GROUP BY lower(o."guestEmail")
    ORDER BY last DESC
    LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`;

  const total = Number(rows[0]?.total ?? 0);
  return {
    rows: rows.map((r) => ({
      email: r.email,
      name: r.name,
      phone: r.phone,
      orderCount: Number(r.orders),
      spendKobo: Number(r.spend ?? 0),
      lastOrderAt: r.last,
    })),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function getCustomer(viewer: Viewer, email: string) {
  const normalized = email.trim().toLowerCase();
  // Older rows may hold mixed-case emails; compare exactly on the lowered value.
  const ids = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Order" WHERE lower("guestEmail") = ${normalized}`;
  if (ids.length === 0) return null;

  const mine = manageableSections(viewer);
  const orders = await prisma.order.findMany({
    where: { AND: [{ id: { in: ids.map((r) => r.id) } }, visibleOrders(viewer)] },
    orderBy: { placedAt: 'desc' },
    select: {
      id: true,
      orderNumber: true,
      placedAt: true,
      status: true,
      totalKobo: true,
      sectionSubtotals: true,
      fulfillmentType: true,
      customerName: true,
      guestPhone: true,
    },
  });
  if (orders.length === 0) return null;

  const note = await prisma.customerNote.findUnique({ where: { email: normalized } });
  return {
    email: normalized,
    note: note?.note ?? '',
    orders: orders.map((o) => ({
      ...o,
      amountKobo:
        viewer.role === 'ADMIN'
          ? o.totalKobo
          : mine.reduce((sum, s) => sum + ((o.sectionSubtotals as Partial<Record<Section, number>>)[s] ?? 0), 0),
    })),
  };
}
