import 'server-only';
import { type Section } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export async function sectionProductCounts() {
  const grouped = await prisma.product.groupBy({ by: ['section'], _count: true });
  const map: Record<Section, number> = { SUPERMARKET: 0, CAFE: 0, BAKERY: 0, RESTAURANT: 0 };
  for (const row of grouped) map[row.section] = row._count;
  return map;
}

export async function listSectionCatalog(section: Section, query?: string) {
  return prisma.product.findMany({
    where: {
      section,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' as const } },
              { sku: { contains: query, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      priceKobo: true,
      isAvailable: true,
      isFeatured: true,
      sku: true,
      stockOnHand: true,
      trackInventory: true,
      lowStockThreshold: true,
      category: { select: { name: true, slug: true, isActive: true } },
      _count: { select: { options: true } },
    },
  });
}

export async function getEditableProduct(section: Section, slug: string) {
  return prisma.product.findUnique({
    where: { section_slug: { section, slug } },
    include: {
      options: { orderBy: { sortOrder: 'asc' }, include: { values: { orderBy: { sortOrder: 'asc' } } } },
    },
  });
}

export async function sectionCategories(section: Section) {
  return prisma.category.findMany({
    where: { section },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true, slug: true, sortOrder: true, isActive: true, _count: { select: { products: true } } },
  });
}

export async function productsForPricing(sections: Section[]) {
  return prisma.product.findMany({
    where: { section: { in: sections } },
    orderBy: [{ section: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, section: true, priceKobo: true, category: { select: { name: true } } },
  });
}
