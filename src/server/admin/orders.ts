import 'server-only';
import type { FulfillmentType, OrderStatus, Prisma, PaymentProviderKind, Section } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'PENDING_PAYMENT',
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
];

/** Next statuses we surface as one-click actions for a given current status. */
export function nextStatuses(current: OrderStatus, fulfillment: FulfillmentType): OrderStatus[] {
  switch (current) {
    case 'PENDING_PAYMENT':
      return ['CANCELLED'];
    case 'RECEIVED':
      return ['PREPARING', 'CANCELLED'];
    case 'PREPARING':
      return ['READY', 'CANCELLED'];
    case 'READY':
      return [fulfillment === 'DELIVERY' ? 'OUT_FOR_DELIVERY' : 'READY_FOR_PICKUP', 'CANCELLED'];
    case 'OUT_FOR_DELIVERY':
    case 'READY_FOR_PICKUP':
      return ['COMPLETED', 'CANCELLED'];
    default:
      return [];
  }
}

export interface OrderFilters {
  status?: OrderStatus;
  section?: Section;
  fulfillmentType?: FulfillmentType;
  paymentMethod?: PaymentProviderKind;
  q?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export async function listOrders(filters: OrderFilters) {
  const pageSize = filters.pageSize ?? 25;
  const page = Math.max(1, filters.page ?? 1);

  const where: Prisma.OrderWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.fulfillmentType ? { fulfillmentType: filters.fulfillmentType } : {}),
    ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
    ...(filters.section ? { items: { some: { section: filters.section } } } : {}),
    ...(filters.from || filters.to
      ? { placedAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { orderNumber: { contains: filters.q, mode: 'insensitive' } },
            { customerName: { contains: filters.q, mode: 'insensitive' } },
            { guestEmail: { contains: filters.q, mode: 'insensitive' } },
            { guestPhone: { contains: filters.q } },
          ],
        }
      : {}),
  };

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
        status: true,
        fulfillmentType: true,
        paymentMethod: true,
        totalKobo: true,
        placedAt: true,
        paidAt: true,
        sectionSubtotals: true,
      },
    }),
    prisma.order.count({ where }),
  ]);

  return { rows, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getOrderDetail(orderNumber: string) {
  return prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: true,
      pickupLocation: true,
      transactions: { orderBy: { createdAt: 'desc' }, include: { events: true } },
      statusEvents: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { name: true, email: true } } } },
      user: { select: { id: true, name: true, email: true } },
    },
  });
}
