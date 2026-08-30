'use client';

import { Search } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

interface Category {
  name: string;
  slug: string;
}

/** Category chips + debounced search, both reflected in the URL query string. */
export function CatalogToolbar({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const activeCategory = params.get('category') ?? '';
  const [query, setQuery] = useState(params.get('q') ?? '');

  useEffect(() => {
    const handle = setTimeout(() => {
      const next = new URLSearchParams(Array.from(params.entries()));
      if (query) next.set('q', query);
      else next.delete('q');
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function setCategory(slug: string) {
    const next = new URLSearchParams(Array.from(params.entries()));
    if (slug) next.set('category', slug);
    else next.delete('category');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search this section…"
          className="h-11 w-full rounded-card border border-border bg-surface pl-9 pr-3 text-sm placeholder:text-muted focus-visible:border-accent"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip active={!activeCategory} onClick={() => setCategory('')}>
          All
        </Chip>
        {categories.map((c) => (
          <Chip key={c.slug} active={activeCategory === c.slug} onClick={() => setCategory(c.slug)}>
            {c.name}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3.5 py-1.5 text-sm transition-colors',
        active
          ? 'border-accent bg-accent/15 text-accent'
          : 'border-border text-foreground/70 hover:border-accent/50 hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
