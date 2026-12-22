import type { Metadata } from 'next';
import { Card } from '@/components/ui/primitives';
import { SECTION_META } from '@/lib/sections';
import { sectionSlug } from '@/server/catalog';
import { limits } from '@/server/rate-limit';
import { findOpenInvite } from '@/server/staff-access';
import { AcceptInviteForm } from './accept-form';

export const metadata: Metadata = { title: 'Set up staff access', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const sp = await searchParams;
  const token = typeof sp.token === 'string' ? sp.token : undefined;
  const invite = token && (await limits.join()).ok ? await findOpenInvite(token) : null;

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl">Set up your access</h1>
        {!invite || !token ? (
          <Card className="mt-6 p-5 text-sm text-muted">
            This link has already been used or has expired. Ask an administrator to send you a new one.
          </Card>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">
              You&apos;ll have <strong>{invite.role === 'ADMIN' ? 'administrator' : 'staff'}</strong> access
              {invite.role === 'STAFF' && invite.sectionScopes.length > 0 && (
                <> for {invite.sectionScopes.map((s) => SECTION_META[sectionSlug(s)].label).join(', ')}</>
              )}
              . Set a password to finish.
            </p>
            <div className="mt-6">
              <AcceptInviteForm token={token} email={invite.email} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
