import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import type { SectionEnum } from '@/server/catalog';

export type SessionUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';
  sectionScopes: SectionEnum[];
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();
  return (session?.user as SessionUser | undefined) ?? null;
}

/** For customer-only pages. */
export async function requireUser(callbackUrl = '/account'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return user;
}

/** For any admin/staff page. */
export async function requireStaff(callbackUrl = '/admin'): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'STAFF')) {
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return user;
}

/** For pages only a full admin may see (settings, staff, all-section reports). */
export async function requireAdmin(callbackUrl = '/admin'): Promise<SessionUser> {
  const user = await requireStaff(callbackUrl);
  if (user.role !== 'ADMIN') redirect('/admin?error=forbidden');
  return user;
}

export function canManageSection(user: SessionUser, section: SectionEnum): boolean {
  return user.role === 'ADMIN' || user.sectionScopes.includes(section);
}

/** Sections this user may manage (ADMIN → all). */
export function manageableSections(user: SessionUser): SectionEnum[] {
  const all: SectionEnum[] = ['SUPERMARKET', 'CAFE', 'RESTAURANT'];
  return user.role === 'ADMIN' ? all : all.filter((s) => user.sectionScopes.includes(s));
}
