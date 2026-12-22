'use server';

import { AuthError } from 'next-auth';
import { z } from 'zod';
import { signIn } from '@/auth';
import { failed, type ActionState } from '@/lib/action-state';
import { newPasswordSchema } from '@/server/passwords';
import { limits } from '@/server/rate-limit';
import { acceptAccessLink } from '@/server/staff-access';

const schema = z.object({
  token: z.string().min(1).max(200),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  password: newPasswordSchema,
});

export async function acceptInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await limits.join()).ok) return failed('Too many attempts. Wait a few minutes and try again.');
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Please check the form.');

  const account = await acceptAccessLink(parsed.data);
  if (!account) return failed('This link has already been used or has expired. Ask an administrator for a new one.');

  try {
    await signIn('credentials', { email: account.email, password: parsed.data.password, redirectTo: '/admin' });
  } catch (err) {
    if (err instanceof AuthError) return { ok: true, message: 'Your password is set. Please sign in.' };
    throw err; // a successful sign-in arrives as a redirect
  }
  return {};
}
