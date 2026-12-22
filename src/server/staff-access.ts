import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import type { Role, Section } from '@prisma/client';
import { addDays } from 'date-fns';
import { env } from '@/env';
import { prisma } from '@/lib/prisma';
import { hashPassword } from './passwords';

/**
 * One-time links for joining the team or setting a new password. The database
 * keeps only a hash, so reading it (a backup, a leaked dump) doesn't give
 * anyone a working link.
 */
const LINK_DAYS = 7;

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createAccessLink(input: {
  email: string;
  role: Extract<Role, 'ADMIN' | 'STAFF'>;
  sectionScopes: Section[];
  /** Null for the very first administrator (scripts/create-admin.ts). */
  invitedById: string | null;
}): Promise<{ id: string; link: string }> {
  const token = randomBytes(32).toString('base64url');
  const email = input.email.toLowerCase();
  const [, invite] = await prisma.$transaction([
    // A new link replaces older ones, so a forgotten email can't be used later.
    prisma.staffInvite.updateMany({ where: { email, acceptedAt: null }, data: { expiresAt: new Date() } }),
    prisma.staffInvite.create({
      data: {
        email,
        role: input.role,
        sectionScopes: input.role === 'STAFF' ? input.sectionScopes : [],
        token: hashToken(token),
        invitedById: input.invitedById,
        expiresAt: addDays(new Date(), LINK_DAYS),
      },
    }),
  ]);
  return { id: invite.id, link: `${env.NEXT_PUBLIC_APP_URL}/join?token=${token}` };
}

export async function findOpenInvite(token: string | undefined) {
  if (!token || token.length > 200) return null;
  const invite = await prisma.staffInvite.findUnique({ where: { token: hashToken(token) } });
  return invite && !invite.acceptedAt && invite.expiresAt > new Date() ? invite : null;
}

/** Use up the link and set the password. Returns null if it was already used or has expired. */
export async function acceptAccessLink(input: { token: string; name: string; password: string }) {
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const where = { token: hashToken(input.token), acceptedAt: null, expiresAt: { gt: now } };
    // Claimed in one statement: two people opening the same link can't both win.
    const { count } = await tx.staffInvite.updateMany({ where, data: { acceptedAt: now } });
    if (count === 0) return null;
    const invite = await tx.staffInvite.findUniqueOrThrow({ where: { token: where.token } });
    const access = { name: input.name, passwordHash, role: invite.role, sectionScopes: invite.sectionScopes };
    const user = await tx.user.upsert({
      where: { email: invite.email },
      update: { ...access, sessionVersion: { increment: 1 } },
      create: { email: invite.email, ...access },
    });
    await tx.auditLog.create({
      data: { actorId: user.id, action: 'staff.access_link_used', entity: 'User', entityId: user.id },
    });
    return { email: user.email };
  });
}
