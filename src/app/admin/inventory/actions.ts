'use server';

import { revalidatePath } from 'next/cache';
import { type InventoryReason } from '@prisma/client';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';

const REASONS: InventoryReason[] = ['RESTOCK', 'ADJUSTMENT', 'DAMAGE', 'RETURN', 'RECOUNT'];

export async function adjustStock(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const productId = String(formData.get('productId'));
  const mode = String(formData.get('mode')); // 'delta' | 'set'
  const amount = Number(formData.get('amount'));
  const reason = String(formData.get('reason')) as InventoryReason;
  const note = String(formData.get('note') ?? '').trim() || null;

  if (!Number.isFinite(amount) || !REASONS.includes(reason)) throw new Error('Invalid input');

  const product = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
  if (!canManageSection(user, product.section)) throw new Error('forbidden');

  const resulting = mode === 'set' ? Math.max(0, Math.round(amount)) : product.stockOnHand + Math.round(amount);
  if (resulting < 0) throw new Error('Stock cannot go negative');
  const change = resulting - product.stockOnHand;

  await prisma.$transaction([
    prisma.product.update({ where: { id: productId }, data: { stockOnHand: resulting, trackInventory: true } }),
    prisma.inventoryLog.create({
      data: { productId, change, reason: mode === 'set' ? 'RECOUNT' : reason, resultingStock: resulting, note, actorId: user.id },
    }),
    prisma.auditLog.create({
      data: { actorId: user.id, action: 'inventory.adjusted', entity: 'Product', entityId: productId, meta: { change, resulting, reason } },
    }),
  ]);

  revalidatePath('/admin/inventory');
}
