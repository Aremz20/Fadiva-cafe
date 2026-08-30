import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-helpers';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Staff sign in', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const user = await getCurrentUser();
  if (user && (user.role === 'ADMIN' || user.role === 'STAFF')) {
    redirect(callbackUrl || '/admin');
  }

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl">Staff sign in</h1>
        <p className="mt-2 text-sm text-muted">
          For Fadiva staff and administrators. Customers don&apos;t need an account —{' '}
          <Link href="/track" className="text-accent hover:underline">
            track an order
          </Link>{' '}
          with your email instead.
        </p>
        <div className="mt-6">
          <LoginForm callbackUrl={callbackUrl} />
        </div>
      </div>
    </div>
  );
}
