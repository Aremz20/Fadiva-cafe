import 'server-only';
import { ACCESS_TOKEN_PATTERN } from '@/lib/ids';
import { prisma } from '@/lib/prisma';

/**
 * Load an order for a customer. The token is the only key: order numbers are
 * printed on receipts and read out over the phone, so they open nothing.
 */
export async function getOrderByToken(token: string) {
  if (!ACCESS_TOKEN_PATTERN.test(token)) return null;
  return prisma.order.findUnique({
    where: { accessToken: token },
    include: {
      items: {
        orderBy: { id: 'asc' },
        include: {
          product: {
            select: {
              slug: true,
              imageUrl: true,
              isAvailable: true,
              trackInventory: true,
              stockOnHand: true,
              stockReserved: true,
            },
          },
        },
      },
      pickupLocation: true,
      transactions: {
        orderBy: { createdAt: 'desc' },
        select: { status: true, provider: true, createdAt: true },
      },
      statusEvents: { orderBy: { createdAt: 'asc' }, select: { id: true, status: true, createdAt: true } },
    },
  });
}

export type CustomerOrder = NonNullable<Awaited<ReturnType<typeof getOrderByToken>>>;

/**
 * /track: exchange an order number + the checkout email for the order's token.
 * The email is compared here, in code. (A case-insensitive database match is a
 * LIKE pattern, so typing "%" as the email used to open anyone's order.)
 */
export async function findOrderToken(orderNumber: string, email: string): Promise<string | null> {
  const order = await prisma.order.findUnique({
    where: { orderNumber: orderNumber.trim().toUpperCase() },
    select: { accessToken: true, guestEmail: true },
  });
  if (!order?.guestEmail) return null;
  return order.guestEmail.trim().toLowerCase() === email.trim().toLowerCase() ? order.accessToken : null;
}
