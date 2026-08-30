'use server';

import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';

export async function saveCustomerNote(formData: FormData): Promise<void> {
  await requireStaff();
  const id = String(formData.get('id'));
  const notes = String(formData.get('adminNotes') ?? '').slice(0, 2000);
  await prisma.user.update({ where: { id }, data: { adminNotes: notes || null } });
  revalidatePath(`/admin/customers/${id}`);
}
