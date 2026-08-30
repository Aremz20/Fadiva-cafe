import Link from 'next/link';
import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { PAID_STATUSES } from '@/server/admin/dashboard';

export const dynamic = 'force-dynamic';

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaff();
  const { q } = await searchParams;

  const customers = await prisma.user.findMany({
    where: {
      role: 'CUSTOMER',
      ...(q
        ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      createdAt: true,
      _count: { select: { orders: true } },
    },
  });

  const spendByUser = await prisma.order.groupBy({
    by: ['userId'],
    where: { userId: { in: customers.map((c) => c.id) }, status: { in: PAID_STATUSES } },
    _sum: { totalKobo: true },
  });
  const spend = new Map(spendByUser.map((s) => [s.userId, s._sum.totalKobo ?? 0]));

  return (
    <div>
      <PageHeader title="Customers" description={`${customers.length} shown`} />
      <form className="mb-4">
        <input
          name="q"
          defaultValue={q ?? ''}
          placeholder="Search name or email"
          className="h-9 w-64 rounded-md border border-border bg-surface px-2 text-sm"
        />
      </form>
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Email</Th>
            <Th>Phone</Th>
            <Th className="text-right">Orders</Th>
            <Th className="text-right">Lifetime spend</Th>
          </tr>
        </thead>
        <tbody>
          {customers.map((c) => (
            <tr key={c.id}>
              <Td>
                <Link href={`/admin/customers/${c.id}`} className="font-medium hover:text-accent">
                  {c.name ?? '—'}
                </Link>
              </Td>
              <Td className="text-muted">{c.email}</Td>
              <Td className="text-muted">{c.phone ?? '—'}</Td>
              <Td className="text-right tabular-nums">{c._count.orders}</Td>
              <Td className="text-right tabular-nums">{formatNaira(spend.get(c.id) ?? 0)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
