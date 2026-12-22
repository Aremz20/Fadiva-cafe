import 'server-only';
import type { Prisma } from '@prisma/client';
import { canManageSection, manageableSections, type SessionUser } from '@/lib/auth-helpers';
import type { SectionEnum } from '@/server/catalog';

export interface AdminNavItem {
  href: string;
  label: string;
  adminOnly?: boolean;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/catalog', label: 'Catalog' },
  { href: '/admin/inventory', label: 'Inventory' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/payments', label: 'Payments' },
  { href: '/admin/reports', label: 'Reports' },
  { href: '/admin/staff', label: 'Staff', adminOnly: true },
  { href: '/admin/settings', label: 'Settings', adminOnly: true },
];

export function navFor(user: SessionUser): AdminNavItem[] {
  return ADMIN_NAV.filter((item) => !item.adminOnly || user.role === 'ADMIN');
}

/**
 * Section rules for staff, in one place. Every admin query takes a Viewer and
 * adds these conditions, so a page cannot forget them.
 *
 *  See an order       it has at least one item from my sections
 *                     (items from other sections and the order total stay hidden)
 *  Act on an order    ALL its items are from my sections. An order has a single
 *                     status, so moving a mixed order needs someone who covers
 *                     every section in it, or an admin.
 *  See a payment      same as "act": a payment covers the whole order
 *  Refunds, manual payments, staff, settings: admins only
 */
export type Viewer = Pick<SessionUser, 'id' | 'role' | 'sectionScopes'>;

export function visibleOrders(viewer: Viewer): Prisma.OrderWhereInput {
  if (viewer.role === 'ADMIN') return {};
  return { items: { some: { section: { in: manageableSections(viewer) } } } };
}

export function ownedOrders(viewer: Viewer): Prisma.OrderWhereInput {
  if (viewer.role === 'ADMIN') return {};
  const mine = manageableSections(viewer);
  return { AND: [{ items: { some: { section: { in: mine } } } }, { items: { every: { section: { in: mine } } } }] };
}

export function canActOnOrder(viewer: Viewer, sections: readonly SectionEnum[]): boolean {
  if (viewer.role === 'ADMIN') return true;
  return sections.length > 0 && sections.every((s) => canManageSection(viewer, s));
}
