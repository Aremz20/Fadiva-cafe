import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { isSectionSlug, SECTION_META } from '@/lib/sections';
import { listSectionCatalog } from '@/server/admin/catalog';
import { sectionEnum } from '@/server/catalog';
import { toggleAvailability } from '../actions';

export const dynamic = 'force-dynamic';

export default async function SectionCatalogPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!isSectionSlug(section)) notFound();
  const enumValue = sectionEnum(section);

  const user = await requireStaff();
  if (!canManageSection(user, enumValue)) notFound();

  const products = await listSectionCatalog(enumValue);

  return (
    <div>
      <PageHeader
        title={`${SECTION_META[section].label} catalog`}
        description={`${products.length} products`}
        actions={
          <Link
            href={`/admin/catalog/${section}/new`}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg hover:opacity-90"
          >
            New product
          </Link>
        }
      />

      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Category</Th>
            {section === 'supermarket' && <Th>SKU</Th>}
            {section === 'supermarket' && <Th className="text-right">Stock</Th>}
            {section !== 'supermarket' && <Th className="text-right">Options</Th>}
            <Th className="text-right">Price</Th>
            <Th>Available</Th>
            <Th></Th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <Td>
                <Link href={`/admin/catalog/${section}/${p.slug}`} className="font-medium hover:text-accent">
                  {p.name}
                </Link>
                {p.isFeatured && <span className="ml-2 text-xs text-accent">featured</span>}
              </Td>
              <Td className="text-muted">{p.category.name}</Td>
              {section === 'supermarket' && <Td className="text-muted">{p.sku ?? '—'}</Td>}
              {section === 'supermarket' && (
                <Td className="text-right tabular-nums">
                  {p.trackInventory ? (
                    <span className={p.stockOnHand <= p.lowStockThreshold ? 'text-danger' : ''}>{p.stockOnHand}</span>
                  ) : (
                    '—'
                  )}
                </Td>
              )}
              {section !== 'supermarket' && <Td className="text-right tabular-nums">{p._count.options}</Td>}
              <Td className="text-right tabular-nums">{formatNaira(p.priceKobo)}</Td>
              <Td>
                <form action={toggleAvailability}>
                  <input type="hidden" name="id" value={p.id} />
                  <button
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      p.isAvailable ? 'bg-success/15 text-success' : 'bg-muted/20 text-muted'
                    }`}
                  >
                    {p.isAvailable ? 'yes' : 'no'}
                  </button>
                </form>
              </Td>
              <Td>
                <Link href={`/admin/catalog/${section}/${p.slug}`} className="text-xs text-accent hover:underline">
                  Edit
                </Link>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
