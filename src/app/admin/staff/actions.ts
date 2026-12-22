'use server';

import { revalidatePath } from 'next/cache';
import { Section } from '@prisma/client';
import { z } from 'zod';
import { done, failed, text, type ActionState } from '@/lib/action-state';
import { requireAdmin } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { sendStaffAccessEmail } from '@/server/notifications';
import { createAccessLink } from '@/server/staff-access';

const sectionsFrom = (formData: FormData): Section[] =>
  Object.values(Section).filter((s) => formData.getAll('sections').includes(s));

export async function setStaffRole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const userId = text(formData, 'userId', 64);
  const role = z.enum(['ADMIN', 'STAFF', 'CUSTOMER']).safeParse(formData.get('role'));
  const sections = sectionsFrom(formData);
  if (!role.success) return failed('Choose a role.');
  // Also guarantees there is always at least one admin left: the one doing this.
  if (userId === admin.id) return failed("You can't change your own access. Ask another administrator.");
  if (role.data === 'STAFF' && sections.length === 0) return failed('Tick at least one section for staff.');

  const { count } = await prisma.user.updateMany({
    where: { id: userId, role: { in: ['ADMIN', 'STAFF'] } },
    data: { role: role.data, sectionScopes: role.data === 'STAFF' ? sections : [], sessionVersion: { increment: 1 } },
  });
  if (count === 0) return failed('This person no longer has access.');
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.role_changed', entity: 'User', entityId: userId, meta: { role: role.data, sections } },
  });
  revalidatePath('/admin/staff');
  return done(role.data === 'CUSTOMER' ? 'Access removed. They have been signed out.' : 'Access updated. They will need to sign in again.');
}

export interface InviteState extends ActionState {
  /** Shown once so the admin can pass it on when email isn't available. */
  link?: string;
}

function describe(status: 'SENT' | 'FAILED' | 'SKIPPED', email: string): string {
  if (status === 'SENT') return `Link emailed to ${email}. It works once and expires in 7 days.`;
  return status === 'FAILED'
    ? `The email to ${email} could not be sent. Pass this link on privately. It works once and expires in 7 days.`
    : `Email is not set up, so pass this link to ${email} privately. It works once and expires in 7 days.`;
}

export async function inviteStaff(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await requireAdmin();
  const email = z.email().safeParse(text(formData, 'email', 200).toLowerCase());
  const role = z.enum(['ADMIN', 'STAFF']).safeParse(formData.get('role'));
  const sections = sectionsFrom(formData);
  if (!email.success) return failed('Enter a valid email address.');
  if (!role.success) return failed('Choose a role.');
  if (role.data === 'STAFF' && sections.length === 0) return failed('Tick at least one section for staff.');

  const existing = await prisma.user.findUnique({ where: { email: email.data }, select: { role: true } });
  if (existing && existing.role !== 'CUSTOMER') {
    return failed('This person already has access. Change it in the table above.');
  }

  const { id, link } = await createAccessLink({
    email: email.data,
    role: role.data,
    sectionScopes: sections,
    invitedById: admin.id,
  });
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.invited', entity: 'StaffInvite', entityId: id, meta: { email: email.data, role: role.data, sections } },
  });
  const status = await sendStaffAccessEmail({
    email: email.data,
    link,
    purpose: 'invite',
    invitedBy: admin.name ?? 'An administrator',
  });
  revalidatePath('/admin/staff');
  return { ...done(describe(status, email.data)), link: status === 'SENT' ? undefined : link };
}

/** For someone who is locked out: a one-time link to choose a new password. */
export async function sendPasswordReset(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: text(formData, 'userId', 64) } });
  if (!user || user.role === 'CUSTOMER') return failed('This person no longer has access.');

  const { id, link } = await createAccessLink({
    email: user.email,
    role: user.role,
    sectionScopes: user.sectionScopes,
    invitedById: admin.id,
  });
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.password_reset_sent', entity: 'StaffInvite', entityId: id, meta: { userId: user.id } },
  });
  const status = await sendStaffAccessEmail({
    email: user.email,
    link,
    purpose: 'reset',
    invitedBy: admin.name ?? 'An administrator',
  });
  return { ...done(describe(status, user.email)), link: status === 'SENT' ? undefined : link };
}

export async function cancelInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = text(formData, 'inviteId', 64);
  const { count } = await prisma.staffInvite.updateMany({ where: { id, acceptedAt: null }, data: { expiresAt: new Date() } });
  if (count === 0) return failed('This invite has already been used.');
  await prisma.auditLog.create({
    data: { actorId: admin.id, action: 'staff.invite_cancelled', entity: 'StaffInvite', entityId: id },
  });
  revalidatePath('/admin/staff');
  return done('Invite cancelled.');
}
