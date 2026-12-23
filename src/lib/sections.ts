/** The three business sections Fadiva operates under one brand. */
export const SECTION_SLUGS = ['supermarket', 'cafe', 'restaurant'] as const;
export type SectionSlug = (typeof SECTION_SLUGS)[number];

/** Sections that serve prepared food — a flat packaging fee applies to these. */
export const FOOD_SECTIONS: readonly SectionSlug[] = ['cafe', 'restaurant'];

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
    tagline: 'Drinks, juice, parfait & bread',
    description: 'Juice, parfait, bread, hot drinks and light snacks.',
    photo: '/images/home/cafe.webp',
  },
  restaurant: {
    label: 'Restaurant',
    tagline: 'Breakfasts, grills & rice dishes',
    description:
      'Full breakfasts, grilled and peppered mains, and rice dishes, for delivery or pickup.',
    photo: '/images/home/restaurant.webp',
  },
};
