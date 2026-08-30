import Link from 'next/link';
import { format } from 'date-fns';
import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { SECTION_META } from '@/lib/sections';
import { prisma } from '@/lib/prisma';
import { sectionSlug } from '@/server/catalog';
import { adjustStock } from './actions';

export const dynamic = 'force-dynamic';

export default async function InventoryPage() {
  const user = await requireStaff();
  const sections = manageableSections(user);

  const [tracked, recentLogs, sellable] = await Promise.all([
    prisma.product.findMany({
      where: { section: { in: sections }, trackInventory: true },
      orderBy: [{ stockOnHand: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, section: true, stockOnHand: true, lowStockThreshold: true },
    }),
    prisma.inventoryLog.findMany({
      where: { product: { section: { in: sections } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { product: { select: { name: true } }, actor: { select: { name: true, email: true } } },
    }),
    prisma.product.findMany({
      where: { section: { in: sections.filter((s) => s !== 'SUPERMARKET') } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, section: true, isAvailable: true },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Inventory" description="Stock levels, adjustments and daily availability." />
        <Table>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th>Section</Th>
              <Th className="text-right">On hand</Th>
              <Th className="text-right">Threshold</Th>
              <Th>Adjust</Th>
            </tr>
          </thead>
          <tbody>
            {tracked.map((p) => (
              <tr key={p.id}>
                <Td>{p.name}</Td>
                <Td className="text-muted">{SECTION_META[sectionSlug(p.section)].label}</Td>
                <Td className={`text-right tabular-nums ${p.stockOnHand <= p.lowStockThreshold ? 'text-danger' : ''}`}>
                  {p.stockOnHand}
                </Td>
                <Td className="text-right tabular-nums">{p.lowStockThreshold}</Td>
                <Td>
                  <form action={adjustStock} className="flex flex-wrap items-center gap-1.5">
                    <input type="hidden" name="productId" value={p.id} />
                    <input type="hidden" name="mode" value="delta" />
                    <input
                      name="amount"
                      type="number"
                      defaultValue={0}
                      className="h-8 w-20 rounded border border-border bg-surface px-2 text-sm"
                      aria-label="Change amount"
                    />
                    <select name="reason" className="h-8 rounded border border-border bg-surface px-1 text-sm">
                      <option value="RESTOCK">Restock</option>
                      <option value="ADJUSTMENT">Adjust</option>
                      <option value="DAMAGE">Damage</option>
                      <option value="RETURN">Return</option>
                    </select>
                    <button className="h-8 rounded bg-accent px-2.5 text-xs font-medium text-accent-fg">Apply</button>
                  </form>
                </Td>
              </tr>
            ))}
            {tracked.length === 0 && (
              <tr>
                <Td className="text-muted">No stock-tracked products. Enable tracking on a supermarket product.</Td>
              </tr>
            )}
          </tbody>
        </Table>
      </div>

      {sellable.length > 0 && (
        <div>
          <h2 className="mb-2 text-lg">Daily availability (café &amp; restaurant)</h2>
          <div className="flex flex-wrap gap-2">
            {sellable.map((p) => (
              <Link
                key={p.id}
                href={`/admin/catalog/${sectionSlug(p.section)}`}
                className={`rounded-full border px-3 py-1 text-xs ${
                  p.isAvailable ? 'border-success/40 text-success' : 'border-muted/40 text-muted line-through'
                }`}
              >
                {p.name}
              </Link>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Toggle availability from the section catalog.</p>
        </div>
      )}

      <div>
        <h2 className="mb-2 text-lg">Recent adjustments</h2>
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Product</Th>
              <Th className="text-right">Change</Th>
              <Th className="text-right">Resulting</Th>
              <Th>Reason</Th>
              <Th>By</Th>
            </tr>
          </thead>
          <tbody>
            {recentLogs.map((l) => (
              <tr key={l.id}>
                <Td className="whitespace-nowrap text-muted">{format(l.createdAt, 'd MMM HH:mm')}</Td>
                <Td>{l.product.name}</Td>
                <Td className={`text-right tabular-nums ${l.change < 0 ? 'text-danger' : 'text-success'}`}>
                  {l.change > 0 ? `+${l.change}` : l.change}
                </Td>
                <Td className="text-right tabular-nums">{l.resultingStock}</Td>
                <Td className="capitalize text-muted">{l.reason.toLowerCase()}</Td>
                <Td className="text-muted">{l.actor?.name ?? l.actor?.email ?? 'system'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
