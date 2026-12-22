import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { fieldClass, PageHeader, Panel } from '@/components/admin/ui';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { isSectionSlug, SECTION_META } from '@/lib/sections';
import { sectionCategories } from '@/server/admin/catalog';
import { sectionEnum } from '@/server/catalog';
import { deleteCategory, saveCategory } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function CategoriesPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isSectionSlug(section)) notFound();
  const user = await requireStaff();
  const enumValue = sectionEnum(section);
  if (!canManageSection(user, enumValue)) notFound();
  const categories = await sectionCategories(enumValue);
  const next = Math.max(0, ...categories.map((c) => c.sortOrder)) + 1;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={`${SECTION_META[section].label} categories`}
        description="Customers see these in order, lowest number first. Hiding a category hides everything in it."
        actions={
          <Link href={`/admin/catalog/${section}`} className="inline-flex min-h-10 items-center text-sm text-accent hover:underline">
            Back to products
          </Link>
        }
      />

      <ul className="space-y-3">
        {categories.map((c) => (
          <li key={c.id} className="rounded-lg border border-border bg-surface p-4">
            <ActionForm action={saveCategory} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={c.id} />
              <input name="sortOrder" type="number" min={0} max={999} defaultValue={c.sortOrder} aria-label={`Order of ${c.name}`} className={`${fieldClass} w-20`} />
              <input name="name" defaultValue={c.name} required maxLength={80} aria-label="Category name" className={`${fieldClass} min-w-40 flex-1`} />
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" name="isActive" defaultChecked={c.isActive} className="accent-accent" /> Shown
              </label>
              <SubmitButton tone="outline">Save</SubmitButton>
            </ActionForm>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
              <span>{c._count.products} product{c._count.products === 1 ? '' : 's'}</span>
              {c._count.products === 0 && (
                <ActionForm action={deleteCategory} confirm={`Delete ${c.name}?`}>
                  <input type="hidden" name="id" value={c.id} />
                  <SubmitButton tone="danger" pendingText="Deleting…">Delete</SubmitButton>
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Panel title="Add a category">
        <ActionForm action={saveCategory} resetOnSuccess className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="section" value={enumValue} />
          <input name="sortOrder" type="number" min={0} max={999} defaultValue={next} aria-label="Order" className={`${fieldClass} w-20`} />
          <input name="name" required maxLength={80} placeholder="Category name" aria-label="New category name" className={`${fieldClass} min-w-40 flex-1`} />
          <SubmitButton pendingText="Adding…">Add</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
