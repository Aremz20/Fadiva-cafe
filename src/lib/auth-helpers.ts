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

/** The signed-in staff member or admin, or null. For route handlers. */
export async function getStaffUser(): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  return user && (user.role === 'ADMIN' || user.role === 'STAFF') ? user : null;
}

/** For every admin page and server action. */
export async function requireStaff(callbackUrl = '/admin'): Promise<SessionUser> {
  const user = await getStaffUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return user;
}

/** For pages and actions only a full admin may use (settings, staff, refunds). */
export async function requireAdmin(callbackUrl = '/admin'): Promise<SessionUser> {
  const user = await requireStaff(callbackUrl);
  if (user.role !== 'ADMIN') redirect('/admin?error=forbidden');
  return user;
}

export function canManageSection(user: Pick<SessionUser, 'role' | 'sectionScopes'>, section: SectionEnum): boolean {
  return user.role === 'ADMIN' || (user.role === 'STAFF' && user.sectionScopes.includes(section));
}

/** Sections this user may manage (ADMIN → all). */
export function manageableSections(user: Pick<SessionUser, 'role' | 'sectionScopes'>): SectionEnum[] {
  const all: SectionEnum[] = ['SUPERMARKET', 'CAFE', 'BAKERY', 'RESTAURANT'];
  return all.filter((s) => canManageSection(user, s));
}

/** Only ever send someone back to a page inside the dashboard. */
export function safeAdminPath(value: string | null | undefined): string {
  if (!value || !/^\/admin(?:[/?#]|$)/.test(value) || value.includes('\\')) return '/admin';
  return value;
}
