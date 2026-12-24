/**
 * What customers can shop. Fadiva Limited has two arms: the supermarket, and
 * Fadiva's Delight, which is the café, bakery and restaurant.
 */
export const SECTION_SLUGS = ['supermarket', 'cafe', 'bakery', 'restaurant'] as const;
export type SectionSlug = (typeof SECTION_SLUGS)[number];

/** Sections that serve prepared food — a flat packaging fee applies to these. */
export const FOOD_SECTIONS: readonly SectionSlug[] = ['cafe', 'bakery', 'restaurant'];

/** The sections of Fadiva's Delight, in menu order. */
export const DELIGHT_SECTIONS = ['cafe', 'bakery', 'restaurant'] as const satisfies readonly SectionSlug[];

/** The two arms and their slogans, as printed on the flyers. */
export const ARMS = {
  supermarket: { name: 'Fadiva Supermarket', slogan: 'Meeting your daily needs' },
  delight: { name: 'Fadiva’s Delight', slogan: 'Satisfying your cravings' },
} as const;

export function isFoodSection(section: SectionSlug): boolean {
  return FOOD_SECTIONS.includes(section);
}

export function isSectionSlug(value: unknown): value is SectionSlug {
  return typeof value === 'string' && (SECTION_SLUGS as readonly string[]).includes(value);
}

export const SECTION_META: Record<
  SectionSlug,
  { label: string; tagline: string; description: string; photo: string }
> = {
  supermarket: {
    label: 'Supermarket',
    tagline: 'Everyday groceries & household',
    description:
      'Packaged goods, fresh produce and household essentials, sold by unit, pack or weight.',
    photo: '/images/home/supermarket.webp',
  },
  cafe: {
    label: 'Café',
    tagline: 'Drinks, juice, parfait & snacks',
    description: 'Hot drinks, fresh juice, parfait and light snacks.',
    photo: '/images/home/cafe.webp',
  },
  bakery: {
    label: 'Bakery',
    tagline: 'Bread & bakes',
    description: 'Bread and bakes from our own small bakery, by the slice, the loaf or in bulk.',
    photo: '/images/home/bakery.webp',
  },
  restaurant: {
    label: 'Restaurant',
    tagline: 'Breakfasts, grills & rice dishes',
    description:
      'Full breakfasts, grilled and peppered mains, and rice dishes, for delivery or pickup.',
    photo: '/images/home/restaurant.webp',
  },
};
