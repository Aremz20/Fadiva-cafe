import 'server-only';
import type { PaymentProviderKind, PaymentStatus, Prisma, Section } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ownedOrders, type Viewer } from './access';

export interface TxFilters {
  provider?: PaymentProviderKind;
  status?: PaymentStatus;
  section?: Section;
  from?: Date;
  to?: Date;
}

export function txWhere(viewer: Viewer, f: TxFilters): Prisma.PaymentTransactionWhereInput {
  return {
    AND: [
      { order: ownedOrders(viewer) },
      f.provider ? { provider: f.provider } : {},
      f.status ? { status: f.status } : {},
      f.section ? { order: { items: { some: { section: f.section } } } } : {},
      f.from || f.to ? { createdAt: { gte: f.from, lte: f.to } } : {},
    ],
  };
}

export async function listTransactions(viewer: Viewer, f: TxFilters, opts: { take?: number; skip?: number } = {}) {
  return prisma.paymentTransaction.findMany({
    where: txWhere(viewer, f),
    orderBy: { createdAt: 'desc' },
    take: opts.take ?? 50,
    skip: opts.skip ?? 0,
    include: { order: { select: { orderNumber: true, totalKobo: true, status: true } } },
  });
}

/** Money actually received, and money given back, for the current filter. */
export async function transactionSummary(viewer: Viewer, f: TxFilters) {
  const where = txWhere(viewer, f);
  const [count, received, refunded] = await Promise.all([
    prisma.paymentTransaction.count({ where }),
    prisma.paymentTransaction.aggregate({
      where: { AND: [where, { status: { in: ['PAID', 'REFUND_REQUESTED', 'REFUNDED'] } }] },
      _sum: { amountPaidKobo: true },
      _count: true,
    }),
    prisma.paymentTransaction.aggregate({
      where: { AND: [where, { status: 'REFUNDED' }] },
      _sum: { refundedAmountKobo: true },
    }),
  ]);
  return {
    count,
    paidCount: received._count,
    receivedKobo: received._sum.amountPaidKobo ?? 0,
    refundedKobo: refunded._sum.refundedAmountKobo ?? 0,
  };
}
