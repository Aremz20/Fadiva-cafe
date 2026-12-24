'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma, UnitType, type Section } from '@prisma/client';
import { z } from 'zod';
import { checkbox, done, failed, text, type ActionState } from '@/lib/action-state';
import { canManageSection, requireStaff } from '@/lib/auth-helpers';
import { isUsableImageUrl } from '@/lib/image-url';
import { formatNaira, nairaToKobo } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { SECTION_META } from '@/lib/sections';
import { sectionSlug } from '@/server/catalog';
import { syncProductOptions } from '@/server/product-options';

const SECTION_ENUM = ['SUPERMARKET', 'CAFE', 'BAKERY', 'RESTAURANT'] as const;

const optionValueSchema = z.object({
  id: z.string().max(64).optional(),
  label: z.string().trim().min(1, 'Name every choice').max(80),
  priceDeltaNaira: z.number().min(0).max(1_000_000),
  isAvailable: z.boolean(),
  isDefault: z.boolean(),
});
const optionSchema = z
  .object({
    id: z.string().max(64).optional(),
    name: z.string().trim().min(1, 'Name every option group').max(80),
    required: z.boolean(),
    minSelect: z.number().int().min(0).max(10),
    maxSelect: z.number().int().min(1).max(10),
    values: z.array(optionValueSchema).min(1, 'Every option group needs at least one choice').max(30),
  })
  .refine((o) => !o.required || Math.max(1, o.minSelect) <= o.maxSelect, 'An option group asks for more choices than it allows')
  .refine((o) => o.values.filter((v) => v.isDefault).length <= o.maxSelect, 'An option group has too many default choices');
const optionsSchema = z.array(optionSchema).max(12);

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'The web address can only use letters, numbers and hyphens')
  .max(140);

const productSchema = z.object({
  categoryId: z.string().min(1, 'Choose a category'),
  name: z.string().trim().min(2, 'Enter a name').max(140),
  slug: slugSchema,
  description: z.string().trim().max(2000),
  imageUrl: z.string().trim().max(500),
  priceNaira: z.coerce.number('Enter a price').positive('Enter a price above zero').max(100_000_000),
  sku: z.string().trim().max(64),
  barcode: z.string().trim().max(64),
  unitType: z.enum(UnitType).nullable(),
  packSize: z.string().trim().max(64),
  stockOnHand: z.coerce.number().int('Stock must be a whole number').min(0).max(1_000_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(1_000_000),
});

export async function saveProduct(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const id = text(formData, 'id', 64) || null;

  // For an existing product the section comes from the database, never the form:
  // otherwise café staff could edit a supermarket product by naming their own.
  const existing = id ? await prisma.product.findUnique({ where: { id } }) : null;
  if (id && !existing) return failed('This product no longer exists.');
  const section = existing?.section ?? SECTION_ENUM.find((s) => s === formData.get('section'));
  if (!section || !canManageSection(user, section)) return failed('You cannot manage this section.');

  const parsed = productSchema.safeParse({
    categoryId: text(formData, 'categoryId', 64),
    name: text(formData, 'name'),
    slug: text(formData, 'slug'),
    description: text(formData, 'description', 2000),
    imageUrl: text(formData, 'imageUrl'),
    priceNaira: formData.get('priceNaira') || undefined,
    sku: text(formData, 'sku'),
    barcode: text(formData, 'barcode'),
    unitType: text(formData, 'unitType') || null,
    packSize: text(formData, 'packSize'),
    stockOnHand: formData.get('stockOnHand') || 0,
    lowStockThreshold: formData.get('lowStockThreshold') || 0,
  });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Please check the form.');
  const data = parsed.data;

  if (data.imageUrl && data.imageUrl !== existing?.imageUrl && !isUsableImageUrl(data.imageUrl)) {
    return failed('Upload the photo here instead of linking to another website.');
  }

  const category = await prisma.category.findUnique({ where: { id: data.categoryId }, select: { section: true } });
  if (category?.section !== section) return failed('Choose a category from this section.');

  let options: z.infer<typeof optionsSchema>;
  try {
    const result = optionsSchema.safeParse(JSON.parse(String(formData.get('optionsJson') || '[]')));
    if (!result.success) return failed(result.error.issues[0]?.message ?? 'Please check the options.');
    options = result.data;
  } catch {
    return failed('The options could not be read. Refresh the page and try again.');
  }

  const trackInventory = checkbox(formData, 'trackInventory');
  const fields = {
    categoryId: data.categoryId,
    name: data.name,
    slug: data.slug,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    priceKobo: nairaToKobo(data.priceNaira),
    isAvailable: checkbox(formData, 'isAvailable'),
    isFeatured: checkbox(formData, 'isFeatured'),
    sku: data.sku || null,
    barcode: data.barcode || null,
    unitType: data.unitType,
    packSize: data.packSize || null,
    trackInventory,
    lowStockThreshold: data.lowStockThreshold,
  };

  let slug: string;
  try {
    slug = await prisma.$transaction(async (tx) => {
      // Stock is only typed in when a product is created or first tracked. After
      // that it moves through Inventory, so saving this form can't undo a sale
      // that happened while it was open.
      const setsStock = trackInventory && !existing?.trackInventory;
      const product = existing
        ? await tx.product.update({
            where: { id: existing.id },
            data: { ...fields, ...(setsStock ? { stockOnHand: data.stockOnHand } : {}) },
          })
        : await tx.product.create({
            data: { section, ...fields, stockOnHand: trackInventory ? data.stockOnHand : 0 },
          });
      if (setsStock) {
        await tx.inventoryLog.create({
          data: {
            productId: product.id,
            change: data.stockOnHand - (existing?.stockOnHand ?? 0),
            reason: 'RECOUNT',
            resultingStock: data.stockOnHand,
            actorId: user.id,
            note: existing ? 'Stock tracking switched on' : 'Opening stock',
          },
        });
      }
      await syncProductOptions(tx, product.id, options);
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: existing ? 'product.updated' : 'product.created',
          entity: 'Product',
          entityId: product.id,
          meta: {
            name: product.name,
            priceKobo: product.priceKobo,
            ...(existing && existing.priceKobo !== product.priceKobo ? { fromKobo: existing.priceKobo } : {}),
          },
        },
      });
      return product.slug;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return failed(
        String(err.meta?.target ?? '').includes('sku')
          ? 'Another product already uses that SKU.'
          : 'Another product in this section already uses that web address.',
      );
    }
    throw err;
  }

  const base = `/${sectionSlug(section)}`;
  revalidatePath(`/admin/catalog${base}`);
  revalidatePath(base);
  revalidatePath(`${base}/${slug}`);
  revalidatePath('/');
  redirect(`/admin/catalog${base}?saved=1`);
}

export async function toggleAvailability(formData: FormData): Promise<void> {
  const user = await requireStaff();
  const id = text(formData, 'id', 64);
  const to = formData.get('to') === '1';
  const product = await prisma.product.findUnique({ where: { id }, select: { section: true, slug: true } });
  if (!product || !canManageSection(user, product.section)) return;
  await prisma.$transaction([
    prisma.product.update({ where: { id }, data: { isAvailable: to } }),
    prisma.auditLog.create({
      data: { actorId: user.id, action: 'product.availability_changed', entity: 'Product', entityId: id, meta: { to } },
    }),
  ]);
  const base = `/${sectionSlug(product.section)}`;
  revalidatePath(`/admin/catalog${base}`);
  revalidatePath('/admin/inventory');
  revalidatePath(base);
}

export async function bulkUpdatePrices(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const wanted = new Map<string, number>();
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('price:')) continue;
    const naira = Number(value);
    if (value === '' || !Number.isFinite(naira) || naira <= 0 || naira > 100_000_000) {
      return failed('Every price must be above zero. Nothing was saved.');
    }
    wanted.set(key.slice(6), nairaToKobo(naira));
  }
  const products = await prisma.product.findMany({
    where: { id: { in: [...wanted.keys()] } },
    select: { id: true, name: true, section: true, priceKobo: true },
  });
  const changes = products.filter((p) => canManageSection(user, p.section) && wanted.get(p.id) !== p.priceKobo);
  if (changes.length === 0) return done('No prices were different, so nothing changed.');

  await prisma.$transaction([
    ...changes.map((p) => prisma.product.update({ where: { id: p.id }, data: { priceKobo: wanted.get(p.id)! } })),
    prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'product.bulk_price_update',
        entity: 'Product',
        meta: { changes: changes.map((p) => ({ id: p.id, name: p.name, from: p.priceKobo, to: wanted.get(p.id)! })) },
      },
    }),
  ]);
  revalidatePath('/', 'layout');
  const only = changes.length === 1 ? changes[0]! : null;
  return done(only ? `${only.name} is now ${formatNaira(wanted.get(only.id)!)}.` : `${changes.length} prices updated.`);
}

// ── Categories ───────────────────────────────────────────────────────────────

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Enter a category name').max(80),
  sortOrder: z.coerce.number().int().min(0).max(999),
});

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function refreshCategories(section: Section) {
  const slug = sectionSlug(section);
  revalidatePath(`/admin/catalog/${slug}/categories`);
  revalidatePath(`/admin/catalog/${slug}`);
  revalidatePath(`/${slug}`);
}

export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const id = text(formData, 'id', 64) || null;
  const existing = id ? await prisma.category.findUnique({ where: { id } }) : null;
  if (id && !existing) return failed('This category no longer exists.');
  const section = existing?.section ?? SECTION_ENUM.find((s) => s === formData.get('section'));
  if (!section || !canManageSection(user, section)) return failed('You cannot manage this section.');

  const parsed = categorySchema.safeParse({ name: text(formData, 'name'), sortOrder: formData.get('sortOrder') || 0 });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Please check the form.');

  try {
    if (existing) {
      // The slug stays put so links and bookmarks keep working after a rename.
      await prisma.category.update({
        where: { id: existing.id },
        data: { ...parsed.data, isActive: checkbox(formData, 'isActive') },
      });
    } else {
      const slug = slugify(parsed.data.name);
      if (!slug) return failed('Use letters or numbers in the name.');
      await prisma.category.create({ data: { section, slug, ...parsed.data } });
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return failed(`${SECTION_META[sectionSlug(section)].label} already has a category like that.`);
    }
    throw err;
  }
  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      action: existing ? 'category.updated' : 'category.created',
      entity: 'Category',
      entityId: existing?.id ?? null,
      meta: { section, name: parsed.data.name },
    },
  });
  refreshCategories(section);
  return done(existing ? 'Saved.' : `${parsed.data.name} added.`);
}

export async function deleteCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const category = await prisma.category.findUnique({
    where: { id: text(formData, 'id', 64) },
    include: { _count: { select: { products: true } } },
  });
  if (!category || !canManageSection(user, category.section)) return failed('You cannot manage this section.');
  if (category._count.products > 0) {
    return failed(`Move its ${category._count.products} product(s) to another category first, or hide it instead.`);
  }
  await prisma.$transaction([
    prisma.category.delete({ where: { id: category.id } }),
    prisma.auditLog.create({
      data: { actorId: user.id, action: 'category.deleted', entity: 'Category', entityId: category.id, meta: { name: category.name } },
    }),
  ]);
  refreshCategories(category.section);
  return done('Category deleted.');
}
