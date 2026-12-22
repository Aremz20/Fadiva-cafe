import { fieldClass, PageHeader, Table, Td, Th } from '@/components/admin/ui';
import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { manageableSections, requireStaff } from '@/lib/auth-helpers';
import { SECTION_META } from '@/lib/sections';
import { productsForPricing } from '@/server/admin/catalog';
import { sectionSlug } from '@/server/catalog';
import { bulkUpdatePrices } from '../actions';

export const dynamic = 'force-dynamic';

export default async function BulkPricesPage() {
  const user = await requireStaff();
  const products = await productsForPricing(manageableSections(user));

  return (
    <ActionForm action={bulkUpdatePrices}>
      <PageHeader
        title="Change many prices"
        description="Edit as many as you like, then save once. Only the prices you change are updated."
        actions={<SubmitButton>Save prices</SubmitButton>}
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
              <Td className="font-medium">{p.name}</Td>
              <Td label="Section" className="text-muted">{SECTION_META[sectionSlug(p.section)].label}</Td>
              <Td label="Category" className="text-muted">{p.category.name}</Td>
              <Td label="Price (₦)" className="text-right">
                <input
                  name={`price:${p.id}`}
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  aria-label={`Price of ${p.name}`}
                  defaultValue={p.priceKobo / 100}
                  className={`${fieldClass} w-32 text-right`}
                />
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <div className="mt-4">
        <SubmitButton>Save prices</SubmitButton>
      </div>
    </ActionForm>
  );
}
