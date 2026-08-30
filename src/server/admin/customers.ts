import 'server-only';
import { prisma } from '@/lib/prisma';
import { PAID_STATUSES } from './dashboard';

/**
 * Fadiva customers are guests — there are no User rows for them. We build the
 * "customer" view by aggregating orders on the email used at checkout.
 */
export interface CustomerSummary {
  email: string;
  name: string;
  phone: string | null;
  orderCount: number;
  lifetimeSpendKobo: number;
  lastOrderAt: Date;
}

export async function listCustomers(query?: string): Promise<CustomerSummary[]> {
  const orders = await prisma.order.findMany({
    where: {
      guestEmail: { not: null },
      ...(query
        ? {
            OR: [
              { guestEmail: { contains: query, mode: 'insensitive' } },
              { customerName: { contains: query, mode: 'insensitive' } },
              { guestPhone: { contains: query } },
            ],
          }
        : {}),
    },
    orderBy: { placedAt: 'desc' },
    select: {
      guestEmail: true,
      guestPhone: true,
      customerName: true,
      placedAt: true,
      totalKobo: true,
      status: true,
    },
  });

  const map = new Map<string, CustomerSummary>();
  for (const o of orders) {
    const email = o.guestEmail!.toLowerCase();
    const existing = map.get(email);
    const paid = PAID_STATUSES.includes(o.status) ? o.totalKobo : 0;
    if (existing) {
      existing.orderCount += 1;
      existing.lifetimeSpendKobo += paid;
    } else {
      map.set(email, {
        email,
        name: o.customerName,
        phone: o.guestPhone,
        orderCount: 1,
        lifetimeSpendKobo: paid,
        lastOrderAt: o.placedAt, // orders are desc, so first seen = most recent
      });
    }
  }
  return [...map.values()];
}

export async function getCustomer(email: string) {
  const normalized = email.toLowerCase();
  const [orders, note] = await Promise.all([
    prisma.order.findMany({
      where: { guestEmail: { equals: normalized, mode: 'insensitive' } },
      orderBy: { placedAt: 'desc' },
      select: {
        id: true,
        orderNumber: true,
        placedAt: true,
        status: true,
        totalKobo: true,
        fulfillmentType: true,
        customerName: true,
        guestPhone: true,
      },
    }),
    prisma.customerNote.findUnique({ where: { email: normalized } }),
  ]);
  if (orders.length === 0) return null;
  return { email: normalized, orders, note: note?.note ?? '' };
}
