import Image from 'next/image';
import { cn } from '@/lib/cn';
import { isUsableImageUrl } from '@/lib/image-url';
import type { SectionSlug } from '@/lib/sections';

/**
 * Product imagery.
 *
 * Real photos (uploaded via the admin, stored as `imageUrl`) always win. When a
 * product has no photo yet we draw a brand-styled illustration chosen from the
 * item's name/category so every card still looks intentional — a rice plate for
 * "Jollof Rice", a parfait glass for "Greek Yoghurt Parfait", and so on.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Glyph library — single-colour line art on `currentColor` (the gold accent).
// ─────────────────────────────────────────────────────────────────────────────

type GlyphKey =
  | 'juice'
  | 'parfait'
  | 'hotdrink'
  | 'ricePlate'
  | 'chicken'
  | 'fish'
  | 'breakfastPlate'
  | 'yam'
  | 'bread'
  | 'pastry'
  | 'riceBag'
  | 'pasta'
  | 'bottle'
  | 'water'
  | 'plantain'
  | 'tomato'
  | 'paperRoll'
  | 'cart'
  | 'cup'
  | 'plate';

const GLYPHS: Record<GlyphKey, React.ReactNode> = {
  juice: (
    <>
      <path d="M40 34h40l-5 58a8 8 0 0 1-8 7H53a8 8 0 0 1-8-7z" />
      <path d="M45 52h30" />
      <path d="M64 34c0-9 7-16 16-18-1 10-7 16-16 18z" />
      <path d="M70 30v-14" strokeLinecap="round" />
    </>
  ),
  parfait: (
    <>
      <path d="M44 30h32l-4 62a6 6 0 0 1-6 6H54a6 6 0 0 1-6-6z" />
      <path d="M46 50h28M47 68h26M48 84h24" />
      <path d="M60 30V14M60 14l10-6M60 14 50 8" strokeLinecap="round" />
    </>
  ),
  hotdrink: (
    <>
      <path d="M30 50h50v22a22 22 0 0 1-22 22h-6a22 22 0 0 1-22-22z" />
      <path d="M80 54h8a12 12 0 0 1 0 24h-6" />
      <path d="M26 100h60" strokeLinecap="round" />
      <path d="M46 38c0-6-6-8-6-14M60 36c0-6-6-8-6-14M74 38c0-6-6-8-6-14" strokeLinecap="round" />
    </>
  ),
  ricePlate: (
    <>
      <ellipse cx="60" cy="70" rx="42" ry="16" />
      <path d="M24 66c8-20 20-30 36-30s28 10 36 30" />
      <circle cx="46" cy="58" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="60" cy="50" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="74" cy="58" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="60" cy="64" r="2.5" fill="currentColor" stroke="none" />
    </>
  ),
  chicken: (
    <>
      <path d="M74 30a20 20 0 1 1-24 30l-14 14a7 7 0 1 1-6-6l14-14a20 20 0 0 1 30-24z" />
      <path d="M40 66 30 76M46 72l-8 8" strokeLinecap="round" />
    </>
  ),
  fish: (
    <>
      <path d="M18 60c14-20 40-28 62-24 12 2 22 12 22 24s-10 22-22 24c-22 4-48-4-62-24z" />
      <path d="M80 60c8-8 14-10 22-14v28c-8-4-14-6-22-14z" />
      <circle cx="40" cy="54" r="3" fill="currentColor" stroke="none" />
      <path d="M52 46c6 8 6 20 0 28" />
    </>
  ),
  breakfastPlate: (
    <>
      <circle cx="60" cy="62" r="40" />
      <circle cx="60" cy="62" r="28" />
      <circle cx="52" cy="58" r="9" />
      <circle cx="52" cy="58" r="3" fill="currentColor" stroke="none" />
      <path d="M64 68c6-4 12-4 16 0" strokeLinecap="round" />
    </>
  ),
  yam: (
    <>
      <ellipse cx="44" cy="46" rx="18" ry="14" />
      <ellipse cx="52" cy="66" rx="18" ry="14" />
      <ellipse cx="44" cy="46" rx="7" ry="5" />
      <ellipse cx="52" cy="66" rx="7" ry="5" />
      <path d="M74 70a14 12 0 1 0 28 0z" />
    </>
  ),
  bread: (
    <>
      <path d="M26 60c0-16 16-26 34-26s34 10 34 26v26a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6z" />
      <path d="M40 52c0-8 6-12 6-12M58 50c0-8 6-12 6-12M76 52c0-8 6-12 6-12" strokeLinecap="round" />
    </>
  ),
  pastry: (
    <>
      <path d="M24 92 58 26a4 4 0 0 1 7 0l33 66a4 4 0 0 1-4 6H28a4 4 0 0 1-4-6z" />
      <path d="M44 74c8 6 24 6 32 0" />
    </>
  ),
  riceBag: (
    <>
      <path d="M34 40c8-6 44-6 52 0l6 48a10 10 0 0 1-10 11H38a10 10 0 0 1-10-11z" />
      <path d="M40 40c4-10 36-10 40 0" />
      <path d="M52 40l8-14 8 14" />
      <path d="M44 66h32" strokeLinecap="round" />
    </>
  ),
  pasta: (
    <>
      <path d="M28 44h64l-4 12H32z" />
      <path d="M34 58c4 26 12 40 26 40s22-14 26-40" />
      <path d="M46 62v30M60 64v34M74 62v30" strokeLinecap="round" />
    </>
  ),
  bottle: (
    <>
      <path d="M50 20h20v10l6 12v52a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8V42l6-12z" />
      <path d="M44 58h32" />
      <path d="M52 66h16v22H52z" />
    </>
  ),
  water: (
    <>
      <path d="M52 16h16v8l4 8v60a6 6 0 0 1-6 6H54a6 6 0 0 1-6-6V32l4-8z" />
      <path d="M48 50h24" />
      <path d="M60 60c6 8 9 13 9 18a9 9 0 0 1-18 0c0-5 3-10 9-18z" />
    </>
  ),
  plantain: (
    <>
      <path d="M30 82c-8-24 4-52 30-58 4 16-2 34-14 44-6 6-12 10-16 14z" />
      <path d="M40 88c-4-22 8-44 30-50" />
      <path d="M58 22c2-6 8-8 12-6" strokeLinecap="round" />
    </>
  ),
  tomato: (
    <>
      <circle cx="52" cy="66" r="26" />
      <circle cx="74" cy="58" r="18" />
      <path d="M52 40c0-6-4-10-10-10 2 8 4 10 10 10zM52 40c0-6 4-10 10-10-2 8-4 10-10 10z" />
      <path d="M52 30v-8" strokeLinecap="round" />
    </>
  ),
  paperRoll: (
    <>
      <path d="M34 40h44a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8z" />
      <ellipse cx="34" cy="68" rx="8" ry="20" />
      <ellipse cx="34" cy="68" rx="3" ry="7" />
      <path d="M86 88c6 0 6 12 0 12" />
    </>
  ),
  cart: (
    <path d="M22 30h12l4 6 6 30a6 6 0 0 0 6 5h28a6 6 0 0 0 6-4l8-27H40" strokeLinecap="round" strokeLinejoin="round" />
  ),
  cup: (
    <path d="M34 46h44v20a20 20 0 0 1-20 20h-4a20 20 0 0 1-20-20zM78 50h6a10 10 0 0 1 0 20h-4" />
  ),
  plate: (
    <>
      <circle cx="60" cy="60" r="34" />
      <path d="M30 40v14a4 4 0 0 0 8 0V40M34 40v40" strokeLinecap="round" />
    </>
  ),
};

// Order matters — first match wins. Beverages and prepared dishes are matched
// before generic produce so "Fresh Orange Juice" → glass (not the "Fruit Juice"
// category triggering produce), "Chicken Pie" → pastry, "Banana Bread" → bread.
const KEYWORDS: [RegExp, GlyphKey][] = [
  [/(toilet roll|tissue|paper towel|serviette|kitchen towel)/, 'paperRoll'],
  [/(5\s?kg|10\s?kg|25\s?kg|long grain|parboiled|basmati|bag of rice|rice bag|\bgari\b|\bbeans\b|\bflour\b|semovita)/, 'riceBag'],
  [/(spaghetti|pasta|noodle|macaroni|indomie|vermicelli)/, 'pasta'],
  [/(parfait|yogh?urt|granola)/, 'parfait'],
  [/(juice|smoothie|\borange\b|watermelon|zobo|pineapple|\bmango\b|lemonade)/, 'juice'],
  [/\b(tea|coffee|latte|cappuccino|espresso|hot chocolate|cocoa)\b/, 'hotdrink'],
  [/(\bpie\b|samosa|\bpuff\b|spring roll|\bsnack\b|doughnut|donut|pastry|sausage roll|chin chin|scotch egg)/, 'pastry'],
  [/(chicken|turkey|\bwing\b|drumstick|gizzard|\bbeef\b|goat meat|\bponmo\b|liver|suya)/, 'chicken'],
  [/(fish|titus|croaker|tilapia|catfish|mackerel|\bshrimp\b|\bprawn\b)/, 'fish'],
  [/(full english|american breakfast|breakfast set|continental|pancake)/, 'breakfastPlate'],
  [/\byam\b/, 'yam'],
  [/(bread|toast|\bbun\b|\bloaf\b|croissant|agege)/, 'bread'],
  [/(plantain|\bbanana\b|dodo)/, 'plantain'],
  [/\b(jollof|fried rice|rice and stew|rice & stew|white rice|coconut rice|ofada|rice)\b/, 'ricePlate'],
  [/(bottled water|sachet water|table water|\bwater\b|\bcrate\b)/, 'water'],
  [/(\boil\b|detergent|\bsoap\b|bleach|shampoo|lotion|ketchup|mayonnaise|\bmilk\b|custard|\bmilo\b)/, 'bottle'],
  [/(tomato|\bpepper\b|onion|vegetable|produce|salad|carrot|cucumber|\bugu\b|spinach)/, 'tomato'],
  [/(soft drink|\bsoda\b|\bmalt\b|beverage)/, 'water'],
];

const SECTION_FALLBACK: Record<SectionSlug, GlyphKey> = {
  supermarket: 'cart',
  cafe: 'cup',
  restaurant: 'plate',
};

function glyphKeyFor(name: string, category: string | undefined, section: SectionSlug): GlyphKey {
  const haystack = `${name} ${category ?? ''}`.toLowerCase();
  for (const [re, key] of KEYWORDS) if (re.test(haystack)) return key;
  return SECTION_FALLBACK[section];
}

function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i);
  return Math.abs(h);
}

// ─────────────────────────────────────────────────────────────────────────────

export interface ProductArtProps {
  name: string;
  section: SectionSlug;
  category?: string;
  className?: string;
}

export function ProductArt({ name, section, category, className }: ProductArtProps) {
  const key = glyphKeyFor(name, category, section);
  const h = hash(name + section);
  const rotate = (h % 16) - 8;
  const bg = [
    'from-charcoal-900 via-charcoal-900 to-charcoal-800',
    'from-charcoal-950 via-charcoal-900 to-[#211a10]',
    'from-[#1c1913] via-charcoal-900 to-charcoal-950',
  ][h % 3];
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
        className="pointer-events-none absolute -right-4 -top-5 select-none font-display text-[7.5rem] font-semibold uppercase leading-none text-accent/[0.07]"
        style={{ transform: `rotate(${rotate}deg)` }}
      >
        {initial}
      </span>
      <div
        className="pointer-events-none absolute inset-x-6 bottom-0 h-1/3 rounded-full bg-accent/10 blur-2xl"
        aria-hidden
      />
      <svg
        viewBox="0 0 120 120"
        className="relative h-[58%] w-[58%] text-accent/80"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      >
        {GLYPHS[key]}
      </svg>
    </div>
  );
}

/** Renders the real photo when one exists, otherwise the brand illustration. */
export function ProductImage({
  name,
  section,
  category,
  imageUrl,
  className,
  sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw',
  priority = false,
}: ProductArtProps & { imageUrl?: string | null; sizes?: string; priority?: boolean }) {
  // An address next/image wasn't set up for would crash the page, so fall back.
  if (imageUrl && isUsableImageUrl(imageUrl)) {
    return (
      <div className={cn('relative aspect-square w-full overflow-hidden rounded-card bg-surface-3', className)}>
        <Image
          src={imageUrl}
          alt={name}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      </div>
    );
  }
  return <ProductArt name={name} section={section} category={category} className={className} />;
}
