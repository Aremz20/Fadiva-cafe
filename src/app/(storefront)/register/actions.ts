'use server';

import { AuthError } from 'next-auth';
import { headers } from 'next/headers';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signIn } from '@/auth';
import { prisma } from '@/lib/prisma';
import { clientIp, rateLimit } from '@/lib/rate-limit';

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
});

export interface RegisterState {
  error?: string;
}

function isNextControlFlowError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'digest' in err &&
    typeof (err as { digest: unknown }).digest === 'string' &&
    (err as { digest: string }).digest.startsWith('NEXT_REDIRECT')
  );
}

export async function register(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const h = await headers();
  if (!rateLimit(`register:${clientIp(h)}`, 5, 15 * 60_000).ok) {
    return { error: 'Too many attempts. Please try again later.' };
  }

  const parsed = schema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    phone: formData.get('phone'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Please check the form.' };
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { error: 'An account with that email already exists. Try signing in.' };

  await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      role: 'CUSTOMER',
    },
  });

  try {
    await signIn('credentials', {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: '/account',
    });
    return {};
  } catch (err) {
    if (isNextControlFlowError(err)) throw err;
    if (err instanceof AuthError) return { error: 'Account created — please sign in.' };
    throw err;
  }
}
