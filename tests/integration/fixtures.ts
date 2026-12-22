import type { Section } from '@prisma/client';
import type { CheckoutInput } from '@/lib/checkout-schema';
import { prisma } from '@/lib/prisma';
import { createPendingOrder } from '@/server/orders';
import { mockWebhook } from '@/server/payments/mock';
import { ingestWebhook, initiatePaymentForOrder } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

export { prisma };

export async function resetDatabase() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  await prisma.settings.create({ data: { packagingFeeKobo: 20_000, deliveryFeeFlatKobo: 150_000, deliveryFeeByLocation: false } });
}

let n = 0;
export async function product(section: Section, opts: { priceKobo?: number; stock?: number | null; name?: string } = {}) {
  n++;
  const category = await prisma.category.create({ data: { section, name: `Category ${n}`, slug: `category-${n}` } });
  return prisma.product.create({
    data: {
      section,
      categoryId: category.id,
      name: opts.name ?? `Product ${n}`,
      slug: `product-${n}`,
      priceKobo: opts.priceKobo ?? 100_000,
      trackInventory: opts.stock != null,
      stockOnHand: opts.stock ?? 0,
    },
  });
}

export async function withOption(productId: string, required = true) {
  return prisma.productOption.create({
    data: {
      productId,
      name: 'Sauce',
      required,
      minSelect: required ? 1 : 0,
      maxSelect: 1,
      values: { create: [{ label: 'Egg', sortOrder: 0 }, { label: 'Fish', priceDeltaKobo: 100_000, sortOrder: 1 }] },
    },
    include: { values: { orderBy: { sortOrder: 'asc' } } },
  });
}

export const line = (p: { id: string }, quantity = 1, optionValueIds: string[] = []) => ({
  productId: p.id,
  quantity,
  optionValueIds,
});

export function checkout(items: CheckoutInput['items'], over: Partial<CheckoutInput> = {}): CheckoutInput {
  return {
    items,
    method: 'ONLINE',
    customerName: 'Ada Obi',
    email: 'Ada@Example.com',
    phone: '0803 123 4567',
    fulfillmentType: 'DELIVERY',
    delivery: { line1: '5 Example Road', city: 'Lagos' },
    ...over,
  };
}

export const placeOnline = (items: CheckoutInput['items'], over: Partial<CheckoutInput> = {}) =>
  createPendingOrder(checkout(items, over));
export const placeWhatsapp = (items: CheckoutInput['items'], over: Partial<CheckoutInput> = {}) =>
  createPendingOrder(checkout(items, { method: 'WHATSAPP', ...over }));

export async function startPayment(orderId: string, kind: PaymentProviderKind = 'OPAY') {
  const started = await initiatePaymentForOrder(orderId, kind);
  if (started.outcome !== 'redirect') throw new Error(`expected a checkout link, got ${started.outcome}`);
  return started;
}
export const decide = (reference: string, decision: string, kind: PaymentProviderKind = 'OPAY', nonce?: string) =>
  ingestWebhook(kind, mockWebhook({ reference, decision, ...(nonce ? { nonce } : {}) }));

/** Place an order and pay for it. */
export async function paidOrder(items: CheckoutInput['items'], over: Partial<CheckoutInput> = {}) {
  const order = await placeOnline(items, over);
  const { reference } = await startPayment(order.id);
  await decide(reference, 'success');
  return { ...order, reference };
}

export const orderRow = (id: string) =>
  prisma.order.findUniqueOrThrow({ where: { id }, include: { items: true, transactions: true, statusEvents: true } });
export const stockOf = async (id: string) => {
  const p = await prisma.product.findUniqueOrThrow({ where: { id } });
  return { onHand: p.stockOnHand, held: p.stockReserved };
};

export async function user(role: 'ADMIN' | 'STAFF', sectionScopes: Section[] = []) {
  n++;
  return prisma.user.create({ data: { email: `user${n}@example.com`, name: `User ${n}`, role, sectionScopes } });
}
/** Make every server action in this test run as this person. */
export function signInAs(u: { id: string; name: string | null; email: string; role: string; sectionScopes: Section[] } | null) {
  (globalThis as { __user?: unknown }).__user = u ?? undefined;
}

export function form(fields: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

export const settled = async <T>(jobs: Promise<T>[]) => {
  const results = await Promise.allSettled(jobs);
  return {
    ok: results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
    failed: results.flatMap((r) => (r.status === 'rejected' ? [r.reason as Error] : [])),
  };
};
