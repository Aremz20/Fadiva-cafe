import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/product-form';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { isSectionSlug } from '@/lib/sections';
import { getEditableProduct, sectionCategories } from '@/server/admin/catalog';
import { sectionEnum } from '@/server/catalog';
import { uploadsAvailable } from '@/server/storage';

export const dynamic = 'force-dynamic';

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ section: string; slug: string }>;
}) {
  const { section, slug } = await params;
  if (!isSectionSlug(section)) notFound();
  const enumValue = sectionEnum(section);
  const user = await requireStaff();
  if (!canManageSection(user, enumValue)) notFound();

  const [product, categories] = await Promise.all([
    getEditableProduct(enumValue, slug),
    sectionCategories(enumValue),
  ]);
  if (!product) notFound();

  return (
    <div>
      <PageHeader title={product.name} />
      <ProductForm
        sectionSlug={section}
        sectionEnum={enumValue}
        categories={categories}
        uploads={uploadsAvailable()}
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: product.description,
          imageUrl: product.imageUrl,
          priceKobo: product.priceKobo,
          categoryId: product.categoryId,
          isAvailable: product.isAvailable,
          isFeatured: product.isFeatured,
          sku: product.sku,
          barcode: product.barcode,
          unitType: product.unitType,
          packSize: product.packSize,
          trackInventory: product.trackInventory,
          stockOnHand: product.stockOnHand,
          lowStockThreshold: product.lowStockThreshold,
          options: product.options.map((o) => ({
            id: o.id,
            name: o.name,
            required: o.required,
            minSelect: o.minSelect,
            maxSelect: o.maxSelect,
            values: o.values.map((v) => ({
              id: v.id,
              label: v.label,
              priceDeltaKobo: v.priceDeltaKobo,
              isAvailable: v.isAvailable,
              isDefault: v.isDefault,
            })),
          })),
        }}
      />
    </div>
  );
}
