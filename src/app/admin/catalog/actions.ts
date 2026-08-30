'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { type Section, type UnitType } from '@prisma/client';
import { z } from 'zod';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { nairaToKobo } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { sectionSlug } from '@/server/catalog';

const SECTION_ENUM = ['SUPERMARKET', 'CAFE', 'RESTAURANT'] as const;
const UNIT_TYPES: UnitType[] = ['UNIT', 'PACK', 'BUNDLE', 'CRATE', 'KG', 'G', 'L', 'ML'];

const optionValueSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(80),
  priceDeltaNaira: z.coerce.number().min(0).max(1_000_000).default(0),
  isAvailable: z.coerce.boolean().default(true),
  isDefault: z.coerce.boolean().default(false),
});
const optionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  required: z.coerce.boolean().default(false),
  minSelect: z.coerce.number().int().min(0).max(10).default(0),
  maxSelect: z.coerce.number().int().min(1).max(10).default(1),
  values: z.array(optionValueSchema).min(1),
});

const productSchema = z.object({
  id: z.string().optional(),
  section: z.enum(SECTION_ENUM),
  categoryId: z.string().min(1, 'Choose a category'),
  name: z.string().trim().min(2).max(140),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Lowercase letters, numbers and hyphens only')
    .min(2)
    .max(140),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  imageUrl: z.string().trim().max(500).optional().or(z.literal('')),
  priceNaira: z.coerce.number().min(0).max(100_000_000),
  isAvailable: z.coerce.boolean().default(true),
  isFeatured: z.coerce.boolean().default(false),
  // supermarket
  sku: z.string().trim().max(64).optional().or(z.literal('')),
  barcode: z.string().trim().max(64).optional().or(z.literal('')),
  unitType: z.enum(['', ...UNIT_TYPES]).optional(),
  packSize: z.string().trim().max(64).optional().or(z.literal('')),
  trackInventory: z.coerce.boolean().default(false),
  stockOnHand: z.coerce.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(1_000_000).default(0),
  optionsJson: z.string().optional(),
});

export interface CatalogFormState {
  error?: string;
}

export async function saveProduct(_prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> {
  const user = await requireStaff();
  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Please check the form.' };
  }
  const data = parsed.data;
  const section = data.section as Section;
  if (!canManageSection(user, section)) return { error: 'You cannot manage this section.' };

  let options: z.infer<typeof optionSchema>[] = [];
  if (data.optionsJson) {
    try {
      options = z.array(optionSchema).parse(JSON.parse(data.optionsJson));
    } catch {
      return { error: 'Options are malformed.' };
    }
  }

  const priceKobo = nairaToKobo(data.priceNaira);
  const common = {
    categoryId: data.categoryId,
    name: data.name,
    slug: data.slug,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    priceKobo,
    isAvailable: data.isAvailable,
    isFeatured: data.isFeatured,
    sku: data.sku || null,
    barcode: data.barcode || null,
    unitType: data.unitType ? (data.unitType as UnitType) : null,
    packSize: data.packSize || null,
    trackInventory: data.trackInventory,
    stockOnHand: data.stockOnHand,
    lowStockThreshold: data.lowStockThreshold,
  };

  try {
    const product = data.id
      ? await prisma.product.update({ where: { id: data.id }, data: common })
      : await prisma.product.create({ data: { section, ...common } });

    // Replace option groups wholesale — simplest correct behaviour for admin.
    await prisma.productOption.deleteMany({ where: { productId: product.id } });
    for (const [i, opt] of options.entries()) {
      await prisma.productOption.create({
        data: {
          productId: product.id,
          name: opt.name,
          required: opt.required,
          minSelect: opt.minSelect,
          maxSelect: opt.maxSelect,
          sortOrder: i,
          values: {
            create: opt.values.map((v, j) => ({
              label: v.label,
              priceDeltaKobo: nairaToKobo(v.priceDeltaNaira),
              isAvailable: v.isAvailable,
              isDefault: v.isDefault,
              sortOrder: j,
            })),
          },
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: data.id ? 'product.updated' : 'product.created',
        entity: 'Product',
        entityId: product.id,
        meta: { name: product.name, priceKobo },
      },
    });

    revalidatePath(`/admin/catalog/${sectionSlug(section)}`);
    revalidatePath(`/${sectionSlug(section)}/${product.slug}`);
  } catch (err) {
    if (String(err).includes('Unique constraint')) {
      return { error: 'That slug or SKU is already used in this section.' };
    }
    throw err;
  }

  redirect(`/admin/catalog/${sectionSlug(section)}`);
}

export async function toggleAvailability(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const id = String(formData.get('id'));
  const product = await prisma.product.findUniqueOrThrow({ where: { id } });
  if (!canManageSection(user, product.section)) throw new Error('forbidden');
  await prisma.product.update({ where: { id }, data: { isAvailable: !product.isAvailable } });
  await prisma.auditLog.create({
    data: { actorId: user.id, action: 'product.availability_toggled', entity: 'Product', entityId: id, meta: { to: !product.isAvailable } },
  });
  revalidatePath(`/admin/catalog/${sectionSlug(product.section)}`);
}

export async function bulkUpdatePrices(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const updates: { id: string; priceKobo: number }[] = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('price:')) continue;
    const id = key.slice(6);
    const naira = Number(value);
    if (Number.isFinite(naira) && naira >= 0) updates.push({ id, priceKobo: nairaToKobo(naira) });
  }
  const products = await prisma.product.findMany({
    where: { id: { in: updates.map((u) => u.id) } },
    select: { id: true, section: true, priceKobo: true },
  });
  const bySection = new Map(products.map((p) => [p.id, p]));

  await prisma.$transaction(
    updates
      .filter((u) => {
        const p = bySection.get(u.id);
        return p && p.priceKobo !== u.priceKobo && canManageSection(user, p.section);
      })
      .map((u) => prisma.product.update({ where: { id: u.id }, data: { priceKobo: u.priceKobo } })),
  );
  await prisma.auditLog.create({
    data: { actorId: user.id, action: 'product.bulk_price_update', entity: 'Product', meta: { count: updates.length } },
  });
  revalidatePath('/admin/catalog');
}
