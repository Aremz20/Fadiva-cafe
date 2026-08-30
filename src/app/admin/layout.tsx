import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/admin-shell';
import { requireStaff } from '@/lib/auth-helpers';
import { navFor } from '@/server/admin/access';

export const metadata: Metadata = { title: 'Admin', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  return (
    <AdminShell nav={navFor(user)} user={{ name: user.name, email: user.email, role: user.role }}>
      {children}
    </AdminShell>
  );
}
