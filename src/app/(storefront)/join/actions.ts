'use server';

import { AuthError } from 'next-auth';
import { isAfter } from 'date-fns';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signIn } from '@/auth';
import { prisma } from '@/lib/prisma';

const schema = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
});

export interface AcceptState {
  error?: string;
}

function isRedirect(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'digest' in err &&
    String((err as { digest: unknown }).digest).startsWith('NEXT_REDIRECT')
  );
}

export async function acceptInvite(_prev: AcceptState, formData: FormData): Promise<AcceptState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const invite = await prisma.staffInvite.findUnique({ where: { token: parsed.data.token } });
  if (!invite || invite.acceptedAt || isAfter(new Date(), invite.expiresAt)) {
    return { error: 'This invite is no longer valid.' };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  await prisma.$transaction([
    prisma.user.upsert({
      where: { email: invite.email },
      update: { name: parsed.data.name, passwordHash, role: invite.role, sectionScopes: invite.sectionScopes },
      create: {
        email: invite.email,
        name: parsed.data.name,
        passwordHash,
        role: invite.role,
        sectionScopes: invite.sectionScopes,
      },
    }),
    prisma.staffInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } }),
  ]);

  try {
    await signIn('credentials', {
      email: invite.email,
      password: parsed.data.password,
      redirectTo: '/admin',
    });
    return {};
  } catch (err) {
    if (isRedirect(err)) throw err;
    if (err instanceof AuthError) return { error: 'Account created — please sign in.' };
    throw err;
  }
}
