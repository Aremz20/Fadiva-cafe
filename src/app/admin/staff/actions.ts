'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { addDays } from 'date-fns';
import { type Role, type Section } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';

const SECTIONS: Section[] = ['SUPERMARKET', 'CAFE', 'RESTAURANT'];

function parseSections(raw: string): Section[] {
  return raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is Section => SECTIONS.includes(s as Section));
}

export async function setStaffRole(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = String(formData.get('userId'));
  const role = String(formData.get('role')) as Role;
  const sections = parseSections(String(formData.get('sections') ?? ''));
  if (userId === admin.id) throw new Error('You cannot change your own role.');
  if (!['ADMIN', 'STAFF', 'CUSTOMER'].includes(role)) throw new Error('Invalid role');

  await prisma.user.update({
    where: { id: userId },
    data: { role, sectionScopes: role === 'STAFF' ? sections : [] },
  });
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.role_changed', entity: 'User', entityId: userId, meta: { role, sections } },
  });
  revalidatePath('/admin/staff');
}

const inviteSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(['ADMIN', 'STAFF']),
  sections: z.string().optional().default(''),
});

export interface InviteState {
  ok?: boolean;
  error?: string;
  link?: string;
}

export async function inviteStaff(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await requireAdmin();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: 'Enter a valid email and role.' };

  const token = randomBytes(24).toString('hex');
  const invite = await prisma.staffInvite.create({
    data: {
      email: parsed.data.email,
      role: parsed.data.role,
      sectionScopes: parsed.data.role === 'STAFF' ? parseSections(parsed.data.sections) : [],
      token,
      invitedById: admin.id,
      expiresAt: addDays(new Date(), 7),
    },
  });
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.invited', entity: 'StaffInvite', entityId: invite.id, meta: { email: invite.email } },
  });

  // Email delivery of the invite link lands with the notification provider work.
  return {
    ok: true,
    link: `${process.env.NEXT_PUBLIC_APP_URL}/register?invite=${token}`,
  };
}
