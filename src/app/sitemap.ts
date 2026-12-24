import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { SECTION_SLUGS } from '@/lib/sections';
import { sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const products = await prisma.product
    .findMany({
      where: { isAvailable: true, category: { isActive: true } },
      select: { section: true, slug: true, updatedAt: true },
      take: 20_000,
    })
    .catch(() => []);
  return [
    ...['', '/delight', ...SECTION_SLUGS.map((s) => `/${s}`), '/delivery', '/refunds', '/contact', '/privacy', '/terms'].map((p) => ({
      url: `${origin}${p}`,
    })),
    ...products.map((p) => ({ url: `${origin}/${sectionSlug(p.section)}/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
