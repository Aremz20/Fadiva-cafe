'use server';

import { AuthError } from 'next-auth';
import { headers } from 'next/headers';
import { signIn } from '@/auth';
import { clientIp, rateLimit } from '@/lib/rate-limit';

/** Next.js control-flow errors (redirect/notFound) carry a `digest` string. */
function isNextControlFlowError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'digest' in err &&
    typeof (err as { digest: unknown }).digest === 'string' &&
    ((err as { digest: string }).digest.startsWith('NEXT_REDIRECT') ||
      (err as { digest: string }).digest === 'NEXT_NOT_FOUND')
  );
}

export interface LoginState {
  error?: string;
}

export async function authenticate(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const h = await headers();
  if (!rateLimit(`login:${clientIp(h)}`, 8, 10 * 60_000).ok) {
    return { error: 'Too many attempts. Please wait a few minutes and try again.' };
  }

  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const callbackUrl = String(formData.get('callbackUrl') ?? '/account') || '/account';

  try {
    await signIn('credentials', { email, password, redirectTo: callbackUrl });
    return {};
  } catch (err) {
    // signIn redirects on success — let that propagate.
    if (isNextControlFlowError(err)) throw err;
    if (err instanceof AuthError) return { error: 'Invalid email or password.' };
    throw err;
  }
}
