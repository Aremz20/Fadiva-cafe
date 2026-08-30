import 'server-only';
import type { SessionUser } from '@/lib/auth-helpers';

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
