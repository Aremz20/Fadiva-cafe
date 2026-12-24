import { prisma } from '@/lib/prisma';
import { type SectionSlug } from '@/lib/sections';

/** Map the URL slug to the Prisma enum value and back. */
const SLUG_TO_ENUM = {
  supermarket: 'SUPERMARKET',
  cafe: 'CAFE',
  bakery: 'BAKERY',
  restaurant: 'RESTAURANT',
} as const satisfies Record<SectionSlug, 'SUPERMARKET' | 'CAFE' | 'BAKERY' | 'RESTAURANT'>;

export type SectionEnum = (typeof SLUG_TO_ENUM)[SectionSlug];

export function sectionEnum(slug: SectionSlug): SectionEnum {
  return SLUG_TO_ENUM[slug];
}
export function sectionSlug(value: SectionEnum): SectionSlug {
  return value.toLowerCase() as SectionSlug;
}

export interface CatalogFilters {
  categorySlug?: string;
  query?: string;
}

export async function getCategories(slug: SectionSlug) {
  return prisma.category.findMany({
    where: { section: sectionEnum(slug), isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true, slug: true },
  });
}

export async function getSectionProducts(slug: SectionSlug, filters: CatalogFilters = {}) {
  const section = sectionEnum(slug);
  return prisma.product.findMany({
    where: {
      section,
      isAvailable: true,
      category: { isActive: true, ...(filters.categorySlug ? { slug: filters.categorySlug } : {}) },
      ...(filters.query
        ? {
            OR: [
              { name: { contains: filters.query, mode: 'insensitive' } },
              { description: { contains: filters.query, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      imageUrl: true,
      priceKobo: true,
      packSize: true,
      unitType: true,
      trackInventory: true,
      stockOnHand: true,
      stockReserved: true,
      category: { select: { name: true, slug: true } },
      _count: { select: { options: true } },
    },
  });
}

export async function getProductBySlug(slug: SectionSlug, productSlug: string) {
  return prisma.product.findUnique({
    where: { section_slug: { section: sectionEnum(slug), slug: productSlug } },
    include: {
      category: { select: { name: true, slug: true, isActive: true } },
      options: {
        orderBy: { sortOrder: 'asc' },
        include: { values: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  });
}

export async function getFeaturedProducts(limit = 6) {
  return prisma.product.findMany({
    where: { isFeatured: true, isAvailable: true, category: { isActive: true } },
    orderBy: { updatedAt: 'desc' },
    take: limit,
    select: {
      id: true,
      name: true,
      slug: true,
      section: true,
      priceKobo: true,
      description: true,
      imageUrl: true,
    },
  });
}
