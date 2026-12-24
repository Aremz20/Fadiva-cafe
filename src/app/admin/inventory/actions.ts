'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { done, failed, text, type ActionState } from '@/lib/action-state';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';

const schema = z.object({
  mode: z.enum(['add', 'remove', 'count']),
  amount: z.coerce.number('Enter a number').int('Enter a whole number').min(0).max(1_000_000),
  note: z.string().max(300),
});
const REASON = { add: 'RESTOCK', remove: 'DAMAGE', count: 'RECOUNT' } as const;

export async function adjustStock(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const parsed = schema.safeParse({
    mode: formData.get('mode'),
    amount: formData.get('amount') || undefined,
    note: text(formData, 'note', 300),
  });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Enter a number.');
  const { mode, amount, note } = parsed.data;
  if (mode !== 'count' && amount === 0) return failed('Enter how many units.');

  const productId = text(formData, 'productId', 64);
  const result = await prisma.$transaction(async (tx) => {
    // Locked, so a sale landing at the same moment is counted before or after
    // this change and never lost.
    const [product] = await tx.$queryRaw<{ name: string; section: 'SUPERMARKET' | 'CAFE' | 'BAKERY' | 'RESTAURANT'; stockOnHand: number }[]>`
      SELECT "name", "section"::text AS "section", "stockOnHand" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
    if (!product || !canManageSection(user, product.section)) return failed('You cannot manage this section.');

    const resulting =
      mode === 'count' ? amount : mode === 'add' ? product.stockOnHand + amount : product.stockOnHand - amount;
    if (resulting < 0) return failed(`Only ${product.stockOnHand} of ${product.name} are on hand.`);
    const change = resulting - product.stockOnHand;

    await tx.product.update({ where: { id: productId }, data: { stockOnHand: resulting, trackInventory: true } });
    await tx.inventoryLog.create({
      data: { productId, change, reason: REASON[mode], resultingStock: resulting, note: note || null, actorId: user.id },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: 'inventory.adjusted',
        entity: 'Product',
        entityId: productId,
        meta: { change, resulting, reason: REASON[mode] },
      },
    });
    return done(`${product.name}: ${resulting} on hand.`);
  });

  revalidatePath('/admin/inventory');
  revalidatePath('/admin');
  return result;
}
