import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { SECTION_META } from '@/lib/sections';
import { sectionSlug } from '@/server/catalog';
import { StaffInviteForm } from './staff-invite-form';
import { setStaffRole } from './actions';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  const me = await requireAdmin();
  const staff = await prisma.user.findMany({
    where: { role: { in: ['ADMIN', 'STAFF'] } },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, email: true, role: true, sectionScopes: true, createdAt: true },
  });

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Staff & admins" description="Manage who can access the dashboard and which sections." />
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Sections</Th>
              <Th>Change role</Th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <Td>{s.name ?? '—'}</Td>
                <Td className="text-muted">{s.email}</Td>
                <Td>{s.role}</Td>
                <Td className="text-muted">
                  {s.role === 'ADMIN'
                    ? 'all'
                    : s.sectionScopes.map((x) => SECTION_META[sectionSlug(x)].label).join(', ') || '—'}
                </Td>
                <Td>
                  {s.id === me.id ? (
                    <span className="text-xs text-muted">you</span>
                  ) : (
                    <form action={setStaffRole} className="flex items-center gap-1.5">
                      <input type="hidden" name="userId" value={s.id} />
                      <select name="role" defaultValue={s.role} className="h-8 rounded border border-border bg-surface px-1 text-sm">
                        <option value="ADMIN">Admin</option>
                        <option value="STAFF">Staff</option>
                        <option value="CUSTOMER">Revoke</option>
                      </select>
                      <input
                        name="sections"
                        defaultValue={s.sectionScopes.join(',')}
                        placeholder="SUPERMARKET,CAFE"
                        className="h-8 w-40 rounded border border-border bg-surface px-1 text-xs"
                      />
                      <button className="h-8 rounded bg-accent px-2 text-xs font-medium text-accent-fg">Save</button>
                    </form>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      <div>
        <h2 className="mb-2 text-lg">Invite a teammate</h2>
        <StaffInviteForm />
      </div>
    </div>
  );
}
