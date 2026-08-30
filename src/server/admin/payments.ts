import 'server-only';
import type { PaymentProviderKind, PaymentStatus, Prisma, Section } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export interface TxFilters {
  provider?: PaymentProviderKind;
  status?: PaymentStatus;
  section?: Section;
  from?: Date;
  to?: Date;
}

export function txWhere(f: TxFilters): Prisma.PaymentTransactionWhereInput {
  return {
    ...(f.provider ? { provider: f.provider } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.section ? { order: { items: { some: { section: f.section } } } } : {}),
    ...(f.from || f.to
      ? { createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } }
      : {}),
  };
}

export async function listTransactions(f: TxFilters, take = 200) {
  return prisma.paymentTransaction.findMany({
    where: txWhere(f),
    orderBy: { createdAt: 'desc' },
    take,
    include: { order: { select: { orderNumber: true, totalKobo: true, status: true } } },
  });
}

export async function transactionSummary(f: TxFilters) {
  const grouped = await prisma.paymentTransaction.groupBy({
    by: ['provider', 'status'],
    where: txWhere(f),
    _count: true,
    _sum: { amountKobo: true, amountPaidKobo: true },
  });
  const paidAgg = await prisma.paymentTransaction.aggregate({
    where: { ...txWhere(f), status: 'PAID' },
    _sum: { amountPaidKobo: true },
    _count: true,
  });
  return { grouped, totalPaidKobo: paidAgg._sum.amountPaidKobo ?? 0, paidCount: paidAgg._count };
}
