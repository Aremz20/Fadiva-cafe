'use server';

import { revalidatePath } from 'next/cache';
import { done, failed, text, type ActionState } from '@/lib/action-state';
import { requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { getCustomer } from '@/server/admin/customers';

export async function saveCustomerNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const email = text(formData, 'email', 200).toLowerCase();
  const note = text(formData, 'note', 2000);
  // Only for customers this person can already see.
  if (!email || !(await getCustomer(user, email))) return failed('Customer not found.');

  if (note) {
    await prisma.customerNote.upsert({ where: { email }, update: { note }, create: { email, note } });
  } else {
    await prisma.customerNote.deleteMany({ where: { email } });
  }
  await prisma.auditLog.create({ data: { actorId: user.id, action: 'customer.note_saved', entity: 'CustomerNote' } });
  revalidatePath(`/admin/customers/${encodeURIComponent(email)}`);
  return done(note ? 'Note saved.' : 'Note removed.');
}
