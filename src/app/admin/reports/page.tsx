import { fieldClass, PageHeader, Panel, StatCard, Table, Td, Th } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/sales-chart';
import { buttonClass } from '@/components/ui/button';
import { requireStaff } from '@/lib/auth-helpers';
import { businessDayKey, formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { parseRange } from '@/server/admin/params';
import { reportPeriod, salesByCategory, salesByProduct, salesOverTime } from '@/server/admin/reports';
import { revenueBySection } from '@/server/admin/sales';
import { sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const user = await requireStaff('/admin/reports');
  const sp = await searchParams;
  const range = parseRange(sp.from, sp.to);
  const period = reportPeriod(range.from, range.to);
  const [days, bySection, byCategory, byProduct] = await Promise.all([
    salesOverTime(user, period),
    revenueBySection(user, period),
    salesByCategory(user, period),
    salesByProduct(user, period, 20),
  ]);
  const total = days.reduce((n, d) => n + d.kobo, 0);
  const orders = days.reduce((n, d) => n + d.orders, 0);
  const isAdmin = user.role === 'ADMIN';
  const [from, to] = [businessDayKey(period.from), businessDayKey(period.to)];
  const exportLink = (kind: string) => `/admin/reports/export?kind=${kind}&from=${from}&to=${to}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`${formatBusiness(period.from, 'd MMM yyyy')} to ${formatBusiness(period.to, 'd MMM yyyy')}. Paid orders, by the day they were paid.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={exportLink('days')} className={buttonClass({ variant: 'outline', size: 'sm' })}>Export days</a>
            <a href={exportLink('products')} className={buttonClass({ variant: 'outline', size: 'sm' })}>Export products</a>
          </div>
        }
      />
      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-muted">From<input type="date" name="from" defaultValue={from} className={`${fieldClass} mt-1 block`} /></label>
        <label className="text-sm text-muted">To<input type="date" name="to" defaultValue={to} className={`${fieldClass} mt-1 block`} /></label>
        <button className="h-10 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg">Show</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={isAdmin ? 'Sales' : 'Sales in your sections'} value={formatNaira(total)} sub={isAdmin ? 'fees included, refunds taken off' : 'items only'} />
        <StatCard label="Paid orders" value={String(orders)} />
        <StatCard label="Average order" value={formatNaira(orders ? Math.round(total / orders) : 0)} />
      </div>

      <Panel title="Sales by day">
        {total === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No paid orders in these dates.</p>
        ) : (
          <SalesChart data={days.map((d) => ({ label: d.label, naira: d.kobo / 100, orders: d.orders }))} />
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="By section">
          <Table>
            <thead><tr><Th>Section</Th><Th className="text-right">Units</Th><Th className="text-right">Item sales</Th></tr></thead>
            <tbody>
              {bySection.map((r) => (
                <tr key={r.section}>
                  <Td className="font-medium">{SECTION_META[sectionSlug(r.section)].label}</Td>
                  <Td label="Units" className="text-right tabular-nums">{r.units}</Td>
                  <Td label="Item sales" className="text-right tabular-nums">{formatNaira(r.kobo)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
        <Panel title="By category">
          <Table>
            <thead><tr><Th>Category</Th><Th>Section</Th><Th className="text-right">Item sales</Th></tr></thead>
            <tbody>
              {byCategory.length === 0 && <tr><Td colSpan={3} className="py-6 text-center text-muted">Nothing sold in these dates.</Td></tr>}
              {byCategory.map((r) => (
                <tr key={`${r.section}-${r.category}`}>
                  <Td className="font-medium">{r.category}</Td>
                  <Td label="Section" className="text-muted">{SECTION_META[sectionSlug(r.section)].label}</Td>
                  <Td label="Item sales" className="text-right tabular-nums">{formatNaira(r.kobo)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      </div>

      <Panel title="Top 20 products">
        <Table>
          <thead><tr><Th>Product</Th><Th>Section</Th><Th className="text-right">Units</Th><Th className="text-right">Item sales</Th></tr></thead>
          <tbody>
            {byProduct.length === 0 && <tr><Td colSpan={4} className="py-6 text-center text-muted">Nothing sold in these dates.</Td></tr>}
            {byProduct.map((r) => (
              <tr key={`${r.section}-${r.name}`}>
                <Td className="font-medium">{r.name}</Td>
                <Td label="Section" className="text-muted">{SECTION_META[sectionSlug(r.section)].label}</Td>
                <Td label="Units" className="text-right tabular-nums">{r.units}</Td>
                <Td label="Item sales" className="text-right tabular-nums">{formatNaira(r.kobo)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
    </div>
  );
}
