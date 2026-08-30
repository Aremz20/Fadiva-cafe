'use server';

import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';

export async function saveCustomerNote(formData: FormData): Promise<void> {
  await requireStaff();
  const email = String(formData.get('email') ?? '').toLowerCase();
  const note = String(formData.get('note') ?? '').slice(0, 2000).trim();
  if (!email) return;

  if (note) {
    await prisma.customerNote.upsert({
      where: { email },
      update: { note },
      create: { email, note },
    });
  } else {
    await prisma.customerNote.deleteMany({ where: { email } });
  }
  revalidatePath(`/admin/customers/${encodeURIComponent(email)}`);
}
