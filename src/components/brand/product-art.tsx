import { cn } from '@/lib/cn';
import type { SectionSlug } from '@/lib/sections';

/**
 * Placeholder product imagery: a section-themed line illustration on a
 * gold-on-charcoal gradient, seeded by the item name so each product gets a
 * stable, distinct look. Replaced by real photos uploaded via the admin.
 */

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i);
  return Math.abs(h);
}

const GLYPHS: Record<SectionSlug, React.ReactNode> = {
  supermarket: (
    <path
      d="M18 24h6l3 20a4 4 0 0 0 4 3.4h20a4 4 0 0 0 3.9-3l4.2-15.4H27"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  cafe: (
    <>
      <path
        d="M22 30h26v12a10 10 0 0 1-10 10h-6a10 10 0 0 1-10-10z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M48 33h4a5 5 0 0 1 0 10h-3" stroke="currentColor" strokeWidth="2.5" />
      <path d="M28 20c0 3-2 3-2 6M36 18c0 3-2 3-2 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  restaurant: (
    <>
      <circle cx="38" cy="38" r="15" stroke="currentColor" strokeWidth="2.5" />
      <path d="M18 22v12a4 4 0 0 0 8 0V22M22 22v32" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
};

export function ProductArt({
  name,
  section,
  className,
}: {
  name: string;
  section: SectionSlug;
  className?: string;
}) {
  const h = hash(name + section);
  const rotate = (h % 24) - 12;
  const hue = h % 3;
  const bg = ['from-charcoal-900 to-charcoal-800', 'from-charcoal-950 to-charcoal-900', 'from-[#1e1a12] to-charcoal-900'][hue];
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <div
      className={cn(
        'relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-card bg-gradient-to-br',
        bg,
        className,
      )}
      aria-hidden="true"
    >
      <span
        className="absolute -right-3 -top-4 select-none font-display text-[7rem] font-semibold uppercase text-accent/10"
        style={{ transform: `rotate(${rotate}deg)` }}
      >
        {initial}
      </span>
      <svg viewBox="0 0 72 72" className="h-1/2 w-1/2 text-accent/70">
        {GLYPHS[section]}
      </svg>
    </div>
  );
}
