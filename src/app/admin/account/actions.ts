'use server';

import { signOut } from '@/auth';
import { failed, type ActionState } from '@/lib/action-state';
import { requireStaff } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { checkPassword, hashPassword, newPasswordSchema } from '@/server/passwords';
import { rateLimit } from '@/server/rate-limit';

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff('/admin/account');
  if (!(await rateLimit(`password:${user.id}`, 8, 15 * 60_000)).ok) {
    return failed('Too many attempts. Wait a few minutes and try again.');
  }
  const next = newPasswordSchema.safeParse(String(formData.get('newPassword') ?? ''));
  if (!next.success) return failed(next.error.issues[0]?.message ?? 'Choose a different password.');
  if (next.data !== String(formData.get('confirmPassword') ?? '')) return failed('The two new passwords do not match.');

  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await checkPassword(String(formData.get('currentPassword') ?? ''), row.passwordHash))) {
    return failed('Your current password is not right.');
  }
  await prisma.$transaction([
    // Raising the version signs out every device, this one included.
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(next.data), sessionVersion: { increment: 1 } },
    }),
    prisma.auditLog.create({
      data: { actorId: user.id, action: 'staff.password_changed', entity: 'User', entityId: user.id },
    }),
  ]);
  await signOut({ redirectTo: '/login?changed=1' });
  return {};
}
