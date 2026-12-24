import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { fieldClass, PageHeader, Panel } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { prisma } from '@/lib/prisma';
import { SECTION_META } from '@/lib/sections';
import { sectionSlug, type SectionEnum } from '@/server/catalog';
import { cancelInvite, inviteStaff, sendPasswordReset, setStaffRole } from './actions';

export const dynamic = 'force-dynamic';

const SECTIONS: SectionEnum[] = ['SUPERMARKET', 'CAFE', 'BAKERY', 'RESTAURANT'];

function SectionTicks({ chosen = [] }: { chosen?: SectionEnum[] }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4">
      <legend className="sr-only">Sections (staff only)</legend>
      {SECTIONS.map((s) => (
        <label key={s} className="flex min-h-10 items-center gap-1.5 text-sm">
          <input type="checkbox" name="sections" value={s} defaultChecked={chosen.includes(s)} className="h-4 w-4 accent-accent" />
          {SECTION_META[sectionSlug(s)].label}
        </label>
      ))}
    </fieldset>
  );
}

export default async function StaffPage() {
  const me = await requireAdmin('/admin/staff');
  const [staff, invites] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ['ADMIN', 'STAFF'] } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, email: true, role: true, sectionScopes: true },
    }),
    prisma.staffInvite.findMany({
      where: { acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        title="Staff"
        description="Administrators can do everything. Staff see and manage only the sections you tick."
      />

      <ul className="space-y-3">
        {staff.map((s) => (
          <li key={s.id} className="rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="font-medium">{s.name ?? s.email}</span>
                <span className="block break-all text-sm text-muted">{s.email}</span>
              </div>
              <span className="text-sm text-muted">{s.role === 'ADMIN' ? 'Administrator' : 'Staff'}{s.id === me.id && ' (you)'}</span>
            </div>
            {s.id !== me.id && (
              <div className="mt-3 space-y-2 border-t border-border pt-3">
                <ActionForm action={setStaffRole} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="userId" value={s.id} />
                  <select name="role" defaultValue={s.role} aria-label={`Role of ${s.name ?? s.email}`} className={fieldClass}>
                    <option value="STAFF">Staff</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                  <SectionTicks chosen={s.sectionScopes} />
                  <SubmitButton tone="outline">Save access</SubmitButton>
                </ActionForm>
                <div className="flex flex-wrap gap-3">
                  <ActionForm action={sendPasswordReset}>
                    <input type="hidden" name="userId" value={s.id} />
                    <SubmitButton tone="outline" pendingText="Creating…">Send password reset</SubmitButton>
                  </ActionForm>
                  <ActionForm action={setStaffRole} confirm={`Remove all access for ${s.name ?? s.email}? They are signed out straight away.`}>
                    <input type="hidden" name="userId" value={s.id} />
                    <input type="hidden" name="role" value="CUSTOMER" />
                    <SubmitButton tone="danger">Remove access</SubmitButton>
                  </ActionForm>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <Panel title="Invite someone">
        <ActionForm action={inviteStaff} resetOnSuccess className="flex flex-wrap items-center gap-3">
          <input name="email" type="email" required placeholder="name@example.com" aria-label="Email" className={`${fieldClass} w-full sm:w-64`} />
          <select name="role" defaultValue="STAFF" aria-label="Role" className={fieldClass}>
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Administrator</option>
          </select>
          <SectionTicks />
          <SubmitButton pendingText="Inviting…">Send invite</SubmitButton>
        </ActionForm>
      </Panel>

      {invites.length > 0 && (
        <Panel title="Links not used yet">
          <ul className="divide-y divide-border">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <span>
                  <span className="break-all">{i.email}</span>
                  <span className="block text-muted">
                    {i.role === 'ADMIN' ? 'Administrator' : i.sectionScopes.map((s) => SECTION_META[sectionSlug(s)].label).join(', ')}, expires{' '}
                    {formatBusiness(i.expiresAt, 'd MMM')}
                  </span>
                </span>
                <ActionForm action={cancelInvite}>
                  <input type="hidden" name="inviteId" value={i.id} />
                  <SubmitButton tone="outline">Cancel link</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
