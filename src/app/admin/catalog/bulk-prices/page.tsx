import { PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { Button } from '@/components/ui/button';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { SECTION_META } from '@/lib/sections';
import { allProductsForPricing } from '@/server/admin/catalog';
import { sectionSlug } from '@/server/catalog';
import { bulkUpdatePrices } from '../actions';

export const dynamic = 'force-dynamic';

export default async function BulkPricesPage() {
  const user = await requireStaff();
  const allowed = new Set(manageableSections(user));
  const products = (await allProductsForPricing()).filter((p) => allowed.has(p.section));

  return (
    <form action={bulkUpdatePrices}>
      <PageHeader
        title="Bulk price update"
        description="Prices are subject to change — edit any number of rows and save once."
        actions={<Button type="submit">Save all prices</Button>}
      />
      <Table>
        <thead>
          <tr>
            <Th>Product</Th>
            <Th>Section</Th>
            <Th>Category</Th>
            <Th className="text-right">Price (₦)</Th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <Td>{p.name}</Td>
              <Td className="text-muted">{SECTION_META[sectionSlug(p.section)].label}</Td>
              <Td className="text-muted">{p.category.name}</Td>
              <Td className="text-right">
                <input
                  name={`price:${p.id}`}
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={p.priceKobo / 100}
                  className="h-9 w-32 rounded-md border border-border bg-surface px-2 text-right text-sm focus-visible:border-accent"
                />
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <div className="mt-4">
        <Button type="submit">Save all prices</Button>
      </div>
    </form>
  );
}
