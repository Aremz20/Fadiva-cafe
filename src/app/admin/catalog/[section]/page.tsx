import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fieldClass, PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { buttonClass } from '@/components/ui/button';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { formatNaira } from '@/lib/money';
import { isSectionSlug, SECTION_META } from '@/lib/sections';
import { listSectionCatalog, sectionCategories } from '@/server/admin/catalog';
import { parseSearch } from '@/server/admin/params';
import { sectionEnum } from '@/server/catalog';
import { toggleAvailability } from '../actions';

export const dynamic = 'force-dynamic';

export default async function SectionCatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ q?: string; saved?: string }>;
}) {
  const { section } = await params;
  const sp = await searchParams;
  if (!isSectionSlug(section)) notFound();
  const enumValue = sectionEnum(section);

  const user = await requireStaff();
  if (!canManageSection(user, enumValue)) notFound();

  const q = parseSearch(sp.q);
  const [products, categories] = await Promise.all([listSectionCatalog(enumValue, q), sectionCategories(enumValue)]);

  return (
    <div>
      <PageHeader
        title={SECTION_META[section].label}
        description={`${products.length} product${products.length === 1 ? '' : 's'} in ${categories.length} categories`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/catalog/${section}/categories`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
              Categories
            </Link>
            <Link href={`/admin/catalog/${section}/new`} className={buttonClass({ size: 'sm' })}>
              New product
            </Link>
          </div>
        }
      />
      {sp.saved === '1' && (
        <p role="status" className="mb-4 rounded-lg border border-success/40 bg-success/10 p-3 text-sm">Product saved.</p>
      )}
      <form className="mb-4 flex gap-2">
        <input type="search" name="q" defaultValue={q ?? ''} placeholder="Search by name or SKU" aria-label="Search products" className={`${fieldClass} w-full sm:w-72`} />
        <button className="h-10 rounded-md border border-border bg-surface px-3 text-sm hover:bg-surface-3">Search</button>
      </form>

      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Category</Th>
            {section === 'supermarket' && <Th>SKU</Th>}
            {section === 'supermarket' && <Th className="text-right">Stock</Th>}
            {section !== 'supermarket' && <Th className="text-right">Options</Th>}
            <Th className="text-right">Price</Th>
            <Th>On sale</Th>
            <Th><span className="sr-only">Edit</span></Th>
          </tr>
        </thead>
        <tbody>
          {products.length === 0 && (
            <tr>
              <Td colSpan={7} className="py-8 text-center text-muted">{q ? 'No products match.' : 'No products yet.'}</Td>
            </tr>
          )}
          {products.map((p) => (
            <tr key={p.id}>
              <Td>
                <Link href={`/admin/catalog/${section}/${p.slug}`} className="font-medium hover:text-accent">
                  {p.name}
                </Link>
                {p.isFeatured && <span className="ml-2 text-xs text-accent">featured</span>}
              </Td>
              <Td label="Category" className="text-muted">
                {p.category.name}
                {!p.category.isActive && ' (hidden)'}
              </Td>
              {section === 'supermarket' && <Td label="SKU" className="text-muted">{p.sku ?? '–'}</Td>}
              {section === 'supermarket' && (
                <Td label="Stock" className="text-right tabular-nums">
                  {p.trackInventory ? (
                    <span className={p.stockOnHand <= p.lowStockThreshold ? 'text-danger' : ''}>{p.stockOnHand}</span>
                  ) : (
                    'not tracked'
                  )}
                </Td>
              )}
              {section !== 'supermarket' && <Td label="Options" className="text-right tabular-nums">{p._count.options}</Td>}
              <Td label="Price" className="text-right tabular-nums">{formatNaira(p.priceKobo)}</Td>
              <Td label="On sale">
                <form action={toggleAvailability}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="to" value={p.isAvailable ? '0' : '1'} />
                  <button
                    title={p.isAvailable ? 'Take off sale' : 'Put on sale'}
                    className={`min-h-9 rounded-full px-3 text-xs font-medium ${
                      p.isAvailable ? 'bg-success/15 text-success' : 'bg-muted/20 text-muted'
                    }`}
                  >
                    {p.isAvailable ? 'On sale' : 'Off sale'}
                    <span className="sr-only"> ({p.name}, tap to change)</span>
                  </button>
                </form>
              </Td>
              <Td>
                <Link href={`/admin/catalog/${section}/${p.slug}`} className="inline-flex min-h-9 items-center text-sm text-accent hover:underline">
                  Edit<span className="sr-only"> {p.name}</span>
                </Link>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
