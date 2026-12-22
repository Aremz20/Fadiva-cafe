import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { fieldClass, PageHeader, sentence, Table, Td, Th } from '@/components/admin/ui';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { formatBusiness } from '@/lib/business-time';
import { cn } from '@/lib/cn';
import { prisma } from '@/lib/prisma';
import { SECTION_META } from '@/lib/sections';
import { parseSearch } from '@/server/admin/params';
import { sectionSlug } from '@/server/catalog';
import { toggleAvailability } from '../catalog/actions';
import { adjustStock } from './actions';

export const dynamic = 'force-dynamic';

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireStaff('/admin/inventory');
  const q = parseSearch((await searchParams).q);
  const sections = manageableSections(user);
  const search = q ? { name: { contains: q, mode: 'insensitive' as const } } : {};

  const [tracked, untracked, logs] = await Promise.all([
    prisma.product.findMany({
      where: { section: { in: sections }, trackInventory: true, ...search },
      orderBy: [{ stockOnHand: 'asc' }, { name: 'asc' }],
      take: 300,
      select: { id: true, name: true, section: true, stockOnHand: true, stockReserved: true, lowStockThreshold: true },
    }),
    prisma.product.findMany({
      where: { section: { in: sections }, trackInventory: false, ...search },
      orderBy: [{ section: 'asc' }, { name: 'asc' }],
      take: 300,
      select: { id: true, name: true, section: true, isAvailable: true },
    }),
    prisma.inventoryLog.findMany({
      where: { product: { section: { in: sections }, ...search } },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        product: { select: { name: true } },
        actor: { select: { name: true, email: true } },
        order: { select: { orderNumber: true } },
      },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Inventory" description="Unpaid orders hold their items for a while. Held units can't be sold to anyone else." />
        <form className="mb-4 flex gap-2">
          <input type="search" name="q" defaultValue={q ?? ''} placeholder="Search products" aria-label="Search products" className={`${fieldClass} w-full sm:w-72`} />
          <button className="h-10 rounded-md border border-border bg-surface px-3 text-sm hover:bg-surface-3">Search</button>
        </form>
        <Table>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th className="text-right">On hand</Th>
              <Th className="text-right">Held</Th>
              <Th className="text-right">Can sell</Th>
              <Th>Update</Th>
            </tr>
          </thead>
          <tbody>
            {tracked.length === 0 && (
              <tr>
                <Td colSpan={5} className="py-8 text-center text-muted">
                  {q ? 'No counted products match.' : 'No products are being counted. Tick “Count stock” on a product to start.'}
                </Td>
              </tr>
            )}
            {tracked.map((p) => (
              <tr key={p.id}>
                <Td>
                  <span className="font-medium">{p.name}</span>
                  <span className="block text-xs text-muted">{SECTION_META[sectionSlug(p.section)].label}</span>
                </Td>
                <Td label="On hand" className={cn('text-right tabular-nums', p.stockOnHand <= p.lowStockThreshold && 'font-medium text-danger')}>
                  {p.stockOnHand}
                </Td>
                <Td label="Held" className="text-right tabular-nums">{p.stockReserved}</Td>
                <Td label="Can sell" className="text-right tabular-nums">{Math.max(0, p.stockOnHand - p.stockReserved)}</Td>
                <Td>
                  <ActionForm action={adjustStock} resetOnSuccess className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="productId" value={p.id} />
                    <select name="mode" aria-label={`Change to ${p.name}`} className={fieldClass}>
                      <option value="add">Add</option>
                      <option value="remove">Remove</option>
                      <option value="count">Set to count</option>
                    </select>
                    <input name="amount" type="number" min={0} step={1} inputMode="numeric" required aria-label={`Units of ${p.name}`} className={`${fieldClass} w-20`} />
                    <SubmitButton>Save</SubmitButton>
                  </ActionForm>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      {untracked.length > 0 && (
        <div>
          <h2 className="mb-1 text-lg">Today&apos;s menu</h2>
          <p className="mb-3 text-sm text-muted">Items without a stock count. Tap one to take it off sale or put it back.</p>
          <ul className="flex flex-wrap gap-2">
            {untracked.map((p) => (
              <li key={p.id}>
                <form action={toggleAvailability}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="to" value={p.isAvailable ? '0' : '1'} />
                  <button
                    aria-pressed={p.isAvailable}
                    className={cn(
                      'min-h-10 rounded-full border px-4 text-sm',
                      p.isAvailable ? 'border-success/50 bg-success/10 text-success' : 'border-border text-muted line-through',
                    )}
                  >
                    {p.name}
                    <span className="sr-only">{p.isAvailable ? ', on sale' : ', off sale'}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h2 className="mb-2 text-lg">Recent changes</h2>
        <Table>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th>When</Th>
              <Th className="text-right">Change</Th>
              <Th className="text-right">Left</Th>
              <Th>Why</Th>
              <Th>By</Th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 && (
              <tr><Td colSpan={6} className="py-8 text-center text-muted">Nothing yet.</Td></tr>
            )}
            {logs.map((l) => (
              <tr key={l.id}>
                <Td className="font-medium">{l.product.name}</Td>
                <Td label="When" className="whitespace-nowrap text-muted">{formatBusiness(l.createdAt, 'd MMM HH:mm')}</Td>
                <Td label="Change" className={cn('text-right tabular-nums', l.change < 0 ? 'text-danger' : 'text-success')}>
                  {l.change > 0 ? `+${l.change}` : l.change}
                </Td>
                <Td label="Left" className="text-right tabular-nums">{l.resultingStock}</Td>
                <Td label="Why" className="text-muted">
                  {sentence(l.reason)}
                  {l.order && ` (${l.order.orderNumber})`}
                </Td>
                <Td label="By" className="text-muted">{l.actor?.name ?? l.actor?.email ?? 'Automatic'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
