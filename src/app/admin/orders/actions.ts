'use server';

import { revalidatePath } from 'next/cache';
import { type OrderStatus } from '@prisma/client';
import { requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { notifyOrderStatus } from '@/server/notifications';

const VALID_STATUSES: OrderStatus[] = [
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
];

export async function updateOrderStatus(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const orderId = String(formData.get('orderId'));
  const status = String(formData.get('status')) as OrderStatus;
  const note = String(formData.get('note') ?? '').trim() || null;
  if (!VALID_STATUSES.includes(status)) throw new Error('Invalid status');

  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status === status) return;

  await prisma.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status } });
    await tx.orderStatusEvent.create({
      data: { orderId, status, note, actorId: user.id },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: 'order.status_changed',
        entity: 'Order',
        entityId: orderId,
        meta: { from: order.status, to: status },
      },
    });

    // Restock tracked supermarket items when an order is cancelled after payment.
    if (status === 'CANCELLED' && order.paidAt) {
      const items = await tx.orderItem.findMany({
        where: { orderId, section: 'SUPERMARKET', productId: { not: null } },
        select: { productId: true, quantity: true },
      });
      for (const item of items) {
        if (!item.productId) continue;
        const product = await tx.product.findUnique({
          where: { id: item.productId },
          select: { trackInventory: true, stockOnHand: true },
        });
        if (!product?.trackInventory) continue;
        const resulting = product.stockOnHand + item.quantity;
        await tx.product.update({ where: { id: item.productId }, data: { stockOnHand: resulting } });
        await tx.inventoryLog.create({
          data: {
            productId: item.productId,
            change: item.quantity,
            reason: 'RETURN',
            resultingStock: resulting,
            orderId,
            actorId: user.id,
            note: 'Order cancelled',
          },
        });
      }
    }
  });

  await notifyOrderStatus(
    {
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      email: order.guestEmail,
      phone: order.guestPhone ?? order.deliveryPhone,
      totalKobo: order.totalKobo,
      fulfillmentType: order.fulfillmentType,
    },
    status.replace(/_/g, ' ').toLowerCase(),
  );

  revalidatePath(`/admin/orders/${order.orderNumber}`);
  revalidatePath('/admin/orders');
}

/**
 * Records a refund/void intent. The actual money movement happens in the
 * OPay / Monnify dashboards — this only tracks status for reconciliation.
 */
export async function flagTransaction(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const transactionId = String(formData.get('transactionId'));
  const kind = String(formData.get('kind')); // 'refund' | 'void'
  const note = String(formData.get('note') ?? '').trim() || null;

  const status = kind === 'void' ? 'VOIDED' : 'REFUND_REQUESTED';
  const tx = await prisma.paymentTransaction.update({
    where: { id: transactionId },
    data: { status },
    select: { orderId: true, order: { select: { orderNumber: true } } },
  });
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: `payment.${kind}_flagged`,
      entity: 'PaymentTransaction',
      entityId: transactionId,
      meta: { note },
    },
  });
  revalidatePath(`/admin/orders/${tx.order.orderNumber}`);
  revalidatePath('/admin/payments');
}
