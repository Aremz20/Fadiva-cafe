import Link from 'next/link';
import { PageHeader, Panel, StatCard, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { getDashboardData } from '@/server/admin/dashboard';
import { sectionSlug } from '@/server/catalog';
import { maintainInBackground } from '@/server/maintenance';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await requireStaff();
  const { error } = await searchParams;
  maintainInBackground();

  if (user.role === 'STAFF' && user.sectionScopes.length === 0) {
    return (
      <Panel>
        <p>You don&apos;t have any sections yet. Ask an administrator to add you to one.</p>
      </Panel>
    );
  }

  const d = await getDashboardData(user);
  const orders = (n: number) => `${n} paid order${n === 1 ? '' : 's'}`;
  const isAdmin = user.role === 'ADMIN';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={
          isAdmin
            ? 'Supermarket, café, bakery and restaurant. Times are Lagos time.'
            : `Your sections: ${user.sectionScopes.map((s) => SECTION_META[sectionSlug(s)].label).join(', ')}`
        }
      />
      {error === 'forbidden' && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          Only administrators can open that page.
        </p>
      )}

      {(d.attention > 0 || d.failedMessages > 0) && (
        <div className="space-y-2 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm">
          {d.attention > 0 && (
            <p>
              <Link href="/admin/orders?attention=1" className="font-medium underline">
                {d.attention} order{d.attention === 1 ? ' needs' : 's need'} attention
              </Link>
              , such as a refund, a wrong payment amount or a stock shortage.
            </p>
          )}
          {d.failedMessages > 0 && (
            <p>
              {d.failedMessages} customer message{d.failedMessages === 1 ? '' : 's'} could not be delivered in the last 7
              days. The order page shows which, and lets you send it again.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="To confirm" value={String(d.toConfirm)} sub="from WhatsApp" href="/admin/orders?status=PENDING_CONFIRMATION" />
        <StatCard label="In progress" value={String(d.openOrders)} sub="paid, not finished" href="/admin/orders?open=1" />
        <StatCard label="Awaiting payment" value={String(d.pendingPayment)} sub="not paid yet" href="/admin/orders?status=PENDING_PAYMENT" />
        <StatCard label="Completed" value={String(d.completedOrders)} sub={`${d.cancelledOrders} cancelled`} href="/admin/orders?status=COMPLETED" />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Sales today" value={formatNaira(d.revenue.today.totalKobo)} sub={orders(d.revenue.today.count)} />
        <StatCard label="Last 7 days" value={formatNaira(d.revenue.week.totalKobo)} sub={orders(d.revenue.week.count)} />
        <StatCard label="Last 30 days" value={formatNaira(d.revenue.month.totalKobo)} sub={orders(d.revenue.month.count)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Panel title="Sales by section">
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
              {d.sectionRevenue.map((r) => (
                <tr key={r.section}>
                  <Td>
                    <Link href={`/admin/orders?section=${r.section}`} className="font-medium hover:text-accent">
                      {SECTION_META[sectionSlug(r.section)].label}
                    </Link>
                  </Td>
                  <Td label="Today" className="text-right tabular-nums">{formatNaira(r.today)}</Td>
                  <Td label="7 days" className="text-right tabular-nums">{formatNaira(r.week)}</Td>
                  <Td label="30 days" className="text-right tabular-nums">{formatNaira(r.month)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-2 text-xs text-muted">Items only. Packaging, delivery and refunds are counted in the totals above.</p>
        </Panel>

        <Panel title="Delivery and pickup, last 7 days">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Delivery</dt><dd className="font-medium">{d.fulfilment.delivery}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Pickup</dt><dd className="font-medium">{d.fulfilment.pickup}</dd></div>
          </dl>
        </Panel>
      </div>

      <Panel title="Running low">
        {d.lowStock.length === 0 ? (
          <p className="text-sm text-muted">Everything is above its low-stock level.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Section</Th>
                <Th className="text-right">On hand</Th>
                <Th className="text-right">Low-stock level</Th>
              </tr>
            </thead>
            <tbody>
              {d.lowStock.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <Link href={`/admin/inventory?q=${encodeURIComponent(p.name)}`} className="font-medium hover:text-accent">
                      {p.name}
                    </Link>
                  </Td>
                  <Td label="Section">{SECTION_META[sectionSlug(p.section)].label}</Td>
                  <Td label="On hand" className="text-right font-medium tabular-nums text-danger">{p.stockOnHand}</Td>
                  <Td label="Low-stock level" className="text-right tabular-nums">{p.lowStockThreshold}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
