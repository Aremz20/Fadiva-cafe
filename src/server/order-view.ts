import { prisma } from '@/lib/prisma';

/** Load an order for a customer-facing screen (confirmation, payment, history). */
export async function getOrderByNumber(orderNumber: string) {
  return prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: true,
      pickupLocation: true,
      transactions: { orderBy: { createdAt: 'desc' } },
      statusEvents: { orderBy: { createdAt: 'asc' } },
    },
  });
}

export type CustomerOrder = NonNullable<Awaited<ReturnType<typeof getOrderByNumber>>>;

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Awaiting payment',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  READY: 'Ready',
  OUT_FOR_DELIVERY: 'Out for delivery',
  READY_FOR_PICKUP: 'Ready for pickup',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
