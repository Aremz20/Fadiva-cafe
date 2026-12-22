import Link from 'next/link';
import { PageHeader } from '@/components/admin/ui';
import { buttonClass } from '@/components/ui/button';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';
import { requireStaff, manageableSections } from '@/lib/auth-helpers';
import { sectionProductCounts } from '@/server/admin/catalog';
import { sectionEnum } from '@/server/catalog';

export const dynamic = 'force-dynamic';

export default async function CatalogHome() {
  const user = await requireStaff();
  const counts = await sectionProductCounts();
  const allowed = manageableSections(user);

  return (
    <div>
      <PageHeader
        title="Catalog"
        description="Products and menu items, by section."
        actions={
          <Link
            href="/admin/catalog/bulk-prices"
            className={buttonClass({ variant: 'outline', size: 'sm' })}
          >
            Change many prices
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {SECTION_SLUGS.filter((s) => allowed.includes(sectionEnum(s))).map((s) => (
          <Link
            key={s}
            href={`/admin/catalog/${s}`}
            className="rounded-lg border border-border bg-surface p-5 transition-colors hover:border-accent"
          >
            <h2 className="text-lg">{SECTION_META[s].label}</h2>
            <p className="mt-1 text-sm text-muted">{SECTION_META[s].tagline}</p>
            <p className="mt-3 text-2xl font-semibold">{counts[sectionEnum(s)]}</p>
            <p className="text-xs text-muted">products</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
