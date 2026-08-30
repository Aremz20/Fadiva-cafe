import Link from 'next/link';
import { PageHeader, StatCard, Table, Td, Th } from '@/components/admin/ui';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { getDashboardData } from '@/server/admin/dashboard';
import { sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

const SECTIONS = ['SUPERMARKET', 'CAFE', 'RESTAURANT'] as const;

export default async function AdminDashboardPage() {
  const d = await getDashboardData();

  return (
    <div>
      <PageHeader title="Dashboard" description="Live view across Supermarket, Café and Restaurant." />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Revenue today"
          value={formatNaira(d.revenue.today.totalKobo)}
          sub={`${d.revenue.today.count} paid order${d.revenue.today.count === 1 ? '' : 's'}`}
        />
        <StatCard label="Revenue (7 days)" value={formatNaira(d.revenue.week.totalKobo)} sub={`${d.revenue.week.count} orders`} />
        <StatCard label="Revenue (30 days)" value={formatNaira(d.revenue.month.totalKobo)} sub={`${d.revenue.month.count} orders`} />
        <StatCard
          label="Awaiting payment"
          value={String(d.pendingPayment)}
          sub="unpaid orders"
          href="/admin/orders?status=PENDING_PAYMENT"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="text-lg">Revenue by section</h2>
          <Table>
            <thead>
              <tr>
                <Th>Section</Th>
                <Th className="text-right">Today</Th>
                <Th className="text-right">7 days</Th>
                <Th className="text-right">30 days</Th>
              </tr>
            </thead>
            <tbody>
              {SECTIONS.map((s) => (
                <tr key={s}>
                  <Td>
                    <Link href={`/admin/orders?section=${s}`} className="hover:text-accent">
                      {SECTION_META[sectionSlug(s)].label}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">{formatNaira(d.sectionRevenue.today[s])}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(d.sectionRevenue.week[s])}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(d.sectionRevenue.month[s])}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-xs text-muted">
            Section figures are item revenue only; packaging &amp; delivery fees are tracked at order level.
          </p>
        </div>

        <div className="space-y-6">
          <div className="rounded-lg border border-border bg-surface p-4">
            <h2 className="text-lg">Orders</h2>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-2xl font-semibold">{d.openOrders}</div>
                <div className="text-xs text-muted">in progress</div>
              </div>
              <div>
                <div className="text-2xl font-semibold">{d.completedOrders}</div>
                <div className="text-xs text-muted">completed</div>
              </div>
              <div>
                <div className="text-2xl font-semibold">{d.statusMap.CANCELLED ?? 0}</div>
                <div className="text-xs text-muted">cancelled</div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-4">
            <h2 className="text-lg">Fulfilment split (7 days)</h2>
            <div className="mt-3 flex gap-4 text-sm">
              <span>Delivery: <strong>{d.fulfilment.delivery}</strong></span>
              <span>Pickup: <strong>{d.fulfilment.pickup}</strong></span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg">Low-stock alerts</h2>
          <Link href="/admin/inventory" className="text-sm text-accent hover:underline">
            Manage inventory
          </Link>
        </div>
        {d.lowStock.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Everything is above its threshold.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Section</Th>
                <Th className="text-right">On hand</Th>
                <Th className="text-right">Threshold</Th>
              </tr>
            </thead>
            <tbody>
              {d.lowStock.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <Link href={`/admin/catalog/${sectionSlug(p.section)}/${p.slug}`} className="hover:text-accent">
                      {p.name}
                    </Link>
                  </Td>
                  <Td>{SECTION_META[sectionSlug(p.section)].label}</Td>
                  <Td className="text-right tabular-nums text-danger">{p.stockOnHand}</Td>
                  <Td className="text-right tabular-nums">{p.lowStockThreshold}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </div>
  );
}
