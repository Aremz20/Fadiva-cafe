import 'server-only';
import type { Prisma } from '@prisma/client';

/**
 * Stock movements. Two numbers per product:
 *
 *   stockOnHand    units physically in the shop
 *   stockReserved  units of those held by orders that are not paid yet
 *
 * Every change is a single conditional UPDATE, so the database (not a value
 * read earlier) decides whether there is enough. Two people buying the last
 * unit cannot both succeed. Each order line remembers what it holds, which
 * makes release and restock safe to call twice.
 *
 * Products are always touched in id order so concurrent orders cannot deadlock.
 */
type Tx = Prisma.TransactionClient;

export interface StockShortage {
  productId: string;
  name: string;
  wanted: number;
  available: number;
}

export class OutOfStockError extends Error {
  constructor(public readonly shortage: StockShortage) {
    super(
      shortage.available > 0
        ? `Only ${shortage.available} of "${shortage.name}" left in stock.`
        : `"${shortage.name}" just sold out.`,
    );
    this.name = 'OutOfStockError';
  }
}

async function orderLines(tx: Tx, orderId: string) {
  return tx.orderItem.findMany({
    where: { orderId, productId: { not: null } },
    orderBy: [{ productId: 'asc' }, { id: 'asc' }],
    select: { id: true, productId: true, quantity: true, nameSnapshot: true, stockReserved: true, stockDeducted: true },
  });
}

/** Hold stock for an unpaid order. Throws OutOfStockError and holds nothing if any line is short. */
export async function reserveStock(tx: Tx, orderId: string): Promise<void> {
  for (const line of await orderLines(tx, orderId)) {
    if (line.stockReserved > 0 || line.stockDeducted > 0) continue;
    const productId = line.productId!;
    const updated = await tx.$executeRaw`
      UPDATE "Product"
      SET "stockReserved" = "stockReserved" + ${line.quantity}
      WHERE "id" = ${productId}
        AND "trackInventory" = true
        AND "stockOnHand" - "stockReserved" >= ${line.quantity}`;
    if (updated === 1) {
      await tx.orderItem.update({ where: { id: line.id }, data: { stockReserved: line.quantity } });
      continue;
    }
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { trackInventory: true, stockOnHand: true, stockReserved: true },
    });
    if (!product?.trackInventory) continue; // untracked: nothing to hold
    throw new OutOfStockError({
      productId,
      name: line.nameSnapshot,
      wanted: line.quantity,
      available: Math.max(0, product.stockOnHand - product.stockReserved),
    });
  }
}

/** Give back whatever an unpaid order was holding. */
export async function releaseStock(tx: Tx, orderId: string): Promise<void> {
  for (const line of await orderLines(tx, orderId)) {
    if (line.stockReserved === 0) continue;
    await tx.$executeRaw`
      UPDATE "Product"
      SET "stockReserved" = GREATEST(0, "stockReserved" - ${line.stockReserved})
      WHERE "id" = ${line.productId!}`;
    await tx.orderItem.update({ where: { id: line.id }, data: { stockReserved: 0 } });
  }
}

/**
 * Take paid-for units off the shelf. The customer has already paid, so this
 * never fails: when stock ran short (order expired, then paid late) it takes
 * what is there and reports the shortage for a person to sort out.
 */
export async function deductStock(tx: Tx, orderId: string): Promise<StockShortage[]> {
  const shortages: StockShortage[] = [];
  for (const line of await orderLines(tx, orderId)) {
    if (line.stockDeducted > 0) continue;
    const productId = line.productId!;

    // Lock the row so the read and the write below see the same numbers.
    const [product] = await tx.$queryRaw<
      { trackInventory: boolean; stockOnHand: number; stockReserved: number }[]
    >`SELECT "trackInventory", "stockOnHand", "stockReserved" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
    if (!product) continue;
    if (!product.trackInventory && line.stockReserved === 0) continue;

    // Units other unpaid orders are holding are not ours to take.
    const heldByOthers = Math.max(0, product.stockReserved - line.stockReserved);
    const available = Math.max(0, product.stockOnHand - heldByOthers);
    const taken = Math.min(line.quantity, available);
    if (taken < line.quantity) {
      shortages.push({ productId, name: line.nameSnapshot, wanted: line.quantity, available });
    }

    const resulting = product.stockOnHand - taken;
    await tx.product.update({
      where: { id: productId },
      data: { stockOnHand: resulting, stockReserved: Math.max(0, product.stockReserved - line.stockReserved) },
    });
    await tx.orderItem.update({ where: { id: line.id }, data: { stockReserved: 0, stockDeducted: taken } });
    if (taken > 0) {
      await tx.inventoryLog.create({
        data: { productId, change: -taken, reason: 'SALE', resultingStock: resulting, orderId, note: 'Paid order' },
      });
    }
  }
  return shortages;
}

/** Put a cancelled paid order's units back on the shelf. */
export async function restock(tx: Tx, orderId: string, actorId: string | null): Promise<void> {
  for (const line of await orderLines(tx, orderId)) {
    if (line.stockDeducted === 0) continue;
    const productId = line.productId!;
    const product = await tx.product.update({
      where: { id: productId },
      data: { stockOnHand: { increment: line.stockDeducted } },
      select: { stockOnHand: true },
    });
    await tx.orderItem.update({ where: { id: line.id }, data: { stockDeducted: 0 } });
    await tx.inventoryLog.create({
      data: {
        productId,
        change: line.stockDeducted,
        reason: 'RETURN',
        resultingStock: product.stockOnHand,
        orderId,
        actorId,
        note: 'Order cancelled',
      },
    });
  }
}
