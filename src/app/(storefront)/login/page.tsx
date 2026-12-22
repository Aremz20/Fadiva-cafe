import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getStaffUser, safeAdminPath } from '@/lib/auth-helpers';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Staff sign in', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string | string[]; changed?: string }>;
}) {
  const sp = await searchParams;
  const callbackUrl = safeAdminPath(typeof sp.callbackUrl === 'string' ? sp.callbackUrl : null);
  if (await getStaffUser()) redirect(callbackUrl);

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl">Staff sign in</h1>
        <p className="mt-2 text-sm text-muted">
          For Fadiva staff. Shopping with us? You don&apos;t need an account.{' '}
          <Link href="/track" className="text-accent hover:underline">
            Track an order
          </Link>
        </p>
        {sp.changed === '1' && (
          <p role="status" className="mt-4 rounded-card border border-success/40 bg-success/10 p-3 text-sm">
            Your password was changed. Sign in with the new one.
          </p>
        )}
        <div className="mt-6">
          <LoginForm callbackUrl={callbackUrl} />
        </div>
        <p className="mt-6 text-sm text-muted">Forgotten your password? Ask an administrator to send you a reset link.</p>
      </div>
    </div>
  );
}
