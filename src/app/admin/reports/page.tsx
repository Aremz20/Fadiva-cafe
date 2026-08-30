import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { SalesChart } from '@/components/admin/sales-chart';
import { requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { salesByCategory, salesBySection, salesOverTime } from '@/server/admin/reports';
import { sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  await requireStaff();
  const [overTime, bySection, byCategory] = await Promise.all([
    salesOverTime(14),
    salesBySection(30),
    salesByCategory(30),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Reports" description="Paid sales. Section figures are item revenue only." />
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="mb-3 text-lg">Sales — last 14 days</h2>
          <SalesChart data={overTime} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="mb-2 text-lg">By section (30 days)</h2>
          <Table>
            <thead>
              <tr>
                <Th>Section</Th>
                <Th className="text-right">Items sold</Th>
                <Th className="text-right">Revenue</Th>
              </tr>
            </thead>
            <tbody>
              {bySection.map((r) => (
                <tr key={r.section}>
                  <Td>{SECTION_META[sectionSlug(r.section)].label}</Td>
                  <Td className="text-right tabular-nums">{r.items}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(r.naira * 100)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>

        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="mb-2 text-lg">By category (30 days)</h2>
          <Table>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th className="text-right">Revenue</Th>
              </tr>
            </thead>
            <tbody>
              {byCategory.map((r) => (
                <tr key={r.category}>
                  <Td>{r.category}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(r.naira * 100)}</Td>
                </tr>
              ))}
              {byCategory.length === 0 && (
                <tr>
                  <Td className="text-muted">No paid sales in range.</Td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
      </div>
    </div>
  );
}
