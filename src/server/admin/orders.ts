import 'server-only';
import type { FulfillmentType, OrderChannel, OrderStatus, PaymentProviderKind, Prisma, Section } from '@prisma/client';
import { manageableSections } from '@/lib/auth-helpers';
import { PAID_STATUSES } from '@/lib/order-status';
import { prisma } from '@/lib/prisma';
import { canActOnOrder, visibleOrders, type Viewer } from './access';

export interface OrderFilters {
  status?: OrderStatus;
  section?: Section;
  fulfillmentType?: FulfillmentType;
  paymentMethod?: PaymentProviderKind;
  channel?: OrderChannel;
  attention?: boolean;
  /** Paid and still being worked on. */
  open?: boolean;
  q?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export function orderWhere(viewer: Viewer, f: OrderFilters): Prisma.OrderWhereInput {
  return {
    AND: [
      visibleOrders(viewer),
      f.status ? { status: f.status } : {},
      f.open ? { status: { in: PAID_STATUSES.filter((s) => s !== 'COMPLETED') } } : {},
      f.fulfillmentType ? { fulfillmentType: f.fulfillmentType } : {},
      f.paymentMethod ? { paymentMethod: f.paymentMethod } : {},
      f.channel ? { channel: f.channel } : {},
      f.attention ? { attentionReason: { not: null } } : {},
      f.section ? { items: { some: { section: f.section } } } : {},
      f.from || f.to ? { placedAt: { gte: f.from, lte: f.to } } : {},
      f.q
        ? {
            OR: [
              { orderNumber: { contains: f.q, mode: 'insensitive' } },
              { customerName: { contains: f.q, mode: 'insensitive' } },
              { guestEmail: { contains: f.q, mode: 'insensitive' } },
              { guestPhone: { contains: f.q } },
            ],
          }
        : {},
    ],
  };
}

/** What this viewer may know about an order's money. */
function amountFor(viewer: Viewer, order: { totalKobo: number; sectionSubtotals: Prisma.JsonValue }) {
  const subtotals = (order.sectionSubtotals ?? {}) as Partial<Record<Section, number>>;
  const present = (Object.keys(subtotals) as Section[]).filter((s) => (subtotals[s] ?? 0) > 0);
  const mine = manageableSections(viewer);
  const whole = canActOnOrder(viewer, present);
  return {
    whole,
    amountKobo: whole ? order.totalKobo : mine.reduce((sum, s) => sum + (subtotals[s] ?? 0), 0),
  };
}

export async function listOrders(viewer: Viewer, filters: OrderFilters) {
  const pageSize = filters.pageSize ?? 25;
  const page = Math.max(1, filters.page ?? 1);
  const where = orderWhere(viewer, filters);

  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { placedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        channel: true,
        status: true,
        fulfillmentType: true,
        paymentMethod: true,
        totalKobo: true,
        placedAt: true,
        paidAt: true,
        attentionReason: true,
        sectionSubtotals: true,
      },
    }),
    prisma.order.count({ where }),
  ]);

  return {
    rows: rows.map((o) => ({ ...o, ...amountFor(viewer, o) })),
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/**
 * One order as this viewer may see it: null when none of it is theirs. For a
 * mixed order, staff get their own lines and no order-level money or payments.
 */
export async function getOrderDetail(viewer: Viewer, orderNumber: string) {
  const order = await prisma.order.findFirst({
    where: { AND: [{ orderNumber }, visibleOrders(viewer)] },
    include: {
      items: { orderBy: { id: 'asc' } },
      pickupLocation: true,
      transactions: { orderBy: { createdAt: 'desc' } },
      statusEvents: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { name: true, email: true } } } },
      notifications: { orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });
  if (!order) return null;

  const sections = [...new Set(order.items.map((i) => i.section))];
  const canAct = canActOnOrder(viewer, sections);
  const mine = manageableSections(viewer);
  return {
    ...order,
    sections,
    canAct,
    hiddenSections: sections.filter((s) => !mine.includes(s)),
    items: canAct ? order.items : order.items.filter((i) => mine.includes(i.section)),
    transactions: canAct ? order.transactions : [],
    notifications: canAct ? order.notifications : [],
    attentionReason: canAct ? order.attentionReason : null,
  };
}
export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

/** Load an order for a server action, or null when the viewer may not act on it. */
export async function orderForAction(viewer: Viewer, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, orderNumber: true, fulfillmentType: true, items: { select: { section: true } } },
  });
  if (!order || !canActOnOrder(viewer, [...new Set(order.items.map((i) => i.section))])) return null;
  return order;
}
