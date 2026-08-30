import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isAfter } from 'date-fns';
import { Card } from '@/components/ui/primitives';
import { getCurrentUser } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { SECTION_META } from '@/lib/sections';
import { sectionSlug } from '@/server/catalog';
import { AcceptInviteForm } from './accept-form';

export const metadata: Metadata = { title: 'Accept staff invite', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (await getCurrentUser()) redirect('/admin');

  const invite = token
    ? await prisma.staffInvite.findUnique({ where: { token } })
    : null;

  const invalid =
    !invite || invite.acceptedAt != null || isAfter(new Date(), invite.expiresAt);

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl">Join the Fadiva team</h1>
        {invalid ? (
          <Card className="mt-6 p-5 text-sm text-muted">
            This invite link is invalid, already used, or expired. Ask an administrator to send a
            new one.
          </Card>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">
              You&apos;ve been invited as <strong>{invite!.role}</strong>
              {invite!.role === 'STAFF' && invite!.sectionScopes.length > 0 && (
                <> for {invite!.sectionScopes.map((s) => SECTION_META[sectionSlug(s)].label).join(', ')}</>
              )}
              . Set a password to finish.
            </p>
            <div className="mt-6">
              <AcceptInviteForm token={invite!.token} email={invite!.email} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
