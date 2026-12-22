'use server';

import { AuthError } from 'next-auth';
import { signIn, TooManyAttempts } from '@/auth';
import { failed, type ActionState } from '@/lib/action-state';
import { safeAdminPath } from '@/lib/auth-helpers';

export async function authenticate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await signIn('credentials', {
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      redirectTo: safeAdminPath(String(formData.get('callbackUrl') ?? '')),
    });
    return {};
  } catch (err) {
    if (err instanceof TooManyAttempts) return failed('Too many attempts. Wait a few minutes and try again.');
    if (err instanceof AuthError) return failed('Wrong email or password.');
    throw err; // a successful sign-in arrives as a redirect
  }
}
