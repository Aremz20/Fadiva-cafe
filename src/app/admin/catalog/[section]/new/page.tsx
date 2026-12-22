import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/product-form';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { isSectionSlug, SECTION_META } from '@/lib/sections';
import { sectionCategories } from '@/server/admin/catalog';
import { sectionEnum } from '@/server/catalog';
import { uploadsAvailable } from '@/server/storage';

export const dynamic = 'force-dynamic';

export default async function NewProductPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isSectionSlug(section)) notFound();
  const enumValue = sectionEnum(section);
  const user = await requireStaff();
  if (!canManageSection(user, enumValue)) notFound();

  const categories = await sectionCategories(enumValue);

  return (
    <div>
      <PageHeader title={`New product: ${SECTION_META[section].label}`} />
      <ProductForm sectionSlug={section} sectionEnum={enumValue} categories={categories} uploads={uploadsAvailable()} />
    </div>
  );
}
