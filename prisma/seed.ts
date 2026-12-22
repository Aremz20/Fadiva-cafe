/**
 * Development seed: placeholder catalogue for all three sections, one admin,
 * one supermarket staff user, a pickup location and default settings.
 *
 * Run: `npm run db:seed` (safe to re-run; it never overwrites your edits).
 *
 * NOT for production. It refuses any database that isn't local, because it
 * creates sign-ins whose passwords are printed in the docs. Production starts
 * empty and gets its first administrator from `npm run admin:create`.
 */
import { requireLocalDatabase } from '../scripts/load-env';
import { PrismaClient, type Prisma, type Section } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { nairaToKobo } from '../src/lib/money';

requireLocalDatabase('The development seed');

const prisma = new PrismaClient();

// `||`, not `??`: copying .env.example leaves these set to an empty string, which
// used to create accounts nobody could sign in to.
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!Admin1';
const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD || 'ChangeMe!Staff1';

async function upsertCategory(section: Section, name: string, slug: string, sortOrder: number) {
  return prisma.category.upsert({
    where: { section_slug: { section, slug } },
    update: {},
    create: { section, name, slug, sortOrder },
  });
}

async function upsertProduct(input: {
  section: Section;
  categoryId: string;
  name: string;
  slug: string;
  naira: number;
  description?: string;
  sku?: string;
  unitType?: 'UNIT' | 'PACK' | 'KG' | 'CRATE';
  packSize?: string;
  trackInventory?: boolean;
  stockOnHand?: number;
  lowStockThreshold?: number;
  featured?: boolean;
}) {
  return prisma.product.upsert({
    where: { section_slug: { section: input.section, slug: input.slug } },
    update: {},
    create: {
      section: input.section,
      categoryId: input.categoryId,
      name: input.name,
      slug: input.slug,
      description: input.description,
      priceKobo: nairaToKobo(input.naira),
      sku: input.sku,
      unitType: input.unitType,
      packSize: input.packSize,
      trackInventory: input.trackInventory ?? false,
      stockOnHand: input.stockOnHand ?? 0,
      lowStockThreshold: input.lowStockThreshold ?? 0,
      isFeatured: input.featured ?? false,
    },
  });
}

async function addOption(
  productId: string,
  option: Omit<Prisma.ProductOptionUncheckedCreateInput, 'productId'>,
) {
  if ((await prisma.productOption.count({ where: { productId } })) > 0) return;
  await prisma.productOption.create({ data: { productId, ...option } });
}

async function main() {
  // ---- Settings singleton ----
  await prisma.settings.upsert({
    where: { id: 'singleton' },
    update: {},
    create: {
      businessName: 'Fadiva',
      tagline: 'Supermarket & Café',
      supportEmail: 'hello@fadiva.example',
      supportPhone: '+234 000 000 0000',
      packagingFeeKobo: nairaToKobo(200),
      deliveryFeeFlatKobo: nairaToKobo(1500),
    },
  });

  // ---- Admin + staff users ----
  await prisma.user.upsert({
    where: { email: 'admin@fadiva.example' },
    update: { role: 'ADMIN', passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12) },
    create: {
      email: 'admin@fadiva.example',
      name: 'Fadiva Admin',
      role: 'ADMIN',
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
    },
  });
  await prisma.user.upsert({
    where: { email: 'stock@fadiva.example' },
    update: {
      role: 'STAFF',
      sectionScopes: ['SUPERMARKET'],
      passwordHash: await bcrypt.hash(STAFF_PASSWORD, 12),
    },
    create: {
      email: 'stock@fadiva.example',
      name: 'Supermarket Stock',
      role: 'STAFF',
      sectionScopes: ['SUPERMARKET'],
      passwordHash: await bcrypt.hash(STAFF_PASSWORD, 12),
    },
  });

  // ---- Pickup location (placeholder — edit in admin) ----
  const pickupCount = await prisma.pickupLocation.count();
  if (pickupCount === 0) {
    await prisma.pickupLocation.create({
      data: {
        name: 'Fadiva Store',
        line1: '123 Placeholder Avenue',
        city: 'Lagos',
        phone: '+234 000 000 0000',
        openingHours: {
          mon: { open: '08:00', close: '20:00' },
          tue: { open: '08:00', close: '20:00' },
          wed: { open: '08:00', close: '20:00' },
          thu: { open: '08:00', close: '20:00' },
          fri: { open: '08:00', close: '20:00' },
          sat: { open: '09:00', close: '20:00' },
          sun: { open: '11:00', close: '18:00' },
        },
      },
    });
  }

  // ---- Supermarket ----
  const pantry = await upsertCategory('SUPERMARKET', 'Pantry & Dry Goods', 'pantry', 1);
  const produce = await upsertCategory('SUPERMARKET', 'Fresh Produce', 'produce', 2);
  const household = await upsertCategory('SUPERMARKET', 'Household', 'household', 3);
  const drinks = await upsertCategory('SUPERMARKET', 'Drinks', 'drinks', 4);

  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: pantry.id,
    name: 'Long Grain Rice',
    slug: 'long-grain-rice-5kg',
    naira: 9500,
    sku: 'SM-RICE-5KG',
    unitType: 'PACK',
    packSize: '5 kg',
    trackInventory: true,
    stockOnHand: 60,
    lowStockThreshold: 10,
    description: 'Premium parboiled long grain rice.',
    featured: true,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: pantry.id,
    name: 'Vegetable Oil',
    slug: 'vegetable-oil-3l',
    naira: 7200,
    sku: 'SM-OIL-3L',
    unitType: 'UNIT',
    packSize: '3 L',
    trackInventory: true,
    stockOnHand: 40,
    lowStockThreshold: 8,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: pantry.id,
    name: 'Spaghetti',
    slug: 'spaghetti-500g',
    naira: 950,
    sku: 'SM-SPAG-500',
    unitType: 'PACK',
    packSize: '500 g',
    trackInventory: true,
    stockOnHand: 120,
    lowStockThreshold: 24,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: produce.id,
    name: 'Ripe Plantain',
    slug: 'ripe-plantain-bunch',
    naira: 2500,
    sku: 'SM-PLNT-BN',
    unitType: 'UNIT',
    packSize: 'per bunch',
    trackInventory: true,
    stockOnHand: 25,
    lowStockThreshold: 5,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: produce.id,
    name: 'Tomatoes',
    slug: 'tomatoes-1kg',
    naira: 1800,
    sku: 'SM-TOM-1KG',
    unitType: 'KG',
    packSize: '1 kg',
    trackInventory: true,
    stockOnHand: 30,
    lowStockThreshold: 6,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: household.id,
    name: 'Liquid Detergent',
    slug: 'liquid-detergent-1l',
    naira: 3400,
    sku: 'SM-DET-1L',
    unitType: 'UNIT',
    packSize: '1 L',
    trackInventory: true,
    stockOnHand: 18,
    lowStockThreshold: 6,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: household.id,
    name: 'Toilet Roll (9 pack)',
    slug: 'toilet-roll-9pack',
    naira: 4200,
    sku: 'SM-TR-9',
    unitType: 'PACK',
    packSize: '9 rolls',
    trackInventory: true,
    stockOnHand: 4,
    lowStockThreshold: 6,
  });
  await upsertProduct({
    section: 'SUPERMARKET',
    categoryId: drinks.id,
    name: 'Bottled Water (crate)',
    slug: 'bottled-water-crate',
    naira: 2600,
    sku: 'SM-WTR-CR',
    unitType: 'CRATE',
    packSize: '12 x 75 cl',
    trackInventory: true,
    stockOnHand: 50,
    lowStockThreshold: 10,
  });

  // ---- Café ----
  const cafeDrinks = await upsertCategory('CAFE', 'Drinks', 'drinks', 1);
  const juice = await upsertCategory('CAFE', 'Fruit Juice', 'fruit-juice', 2);
  const parfait = await upsertCategory('CAFE', 'Parfait', 'parfait', 3);
  const bread = await upsertCategory('CAFE', 'Bread', 'bread', 4);
  const snacks = await upsertCategory('CAFE', 'Snacks', 'snacks', 5);

  const tea = await upsertProduct({
    section: 'CAFE',
    categoryId: cafeDrinks.id,
    name: 'Tea',
    slug: 'tea',
    naira: 1000,
    description: 'Hot tea, your way.',
    featured: true,
  });
  await addOption(tea.id, {
    name: 'Sweetness',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    values: { create: [{ label: 'Sweetened', isDefault: true }, { label: 'Unsweetened' }] },
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: juice.id,
    name: 'Fresh Orange Juice',
    slug: 'fresh-orange-juice',
    naira: 2000,
    description: 'Freshly pressed, no added sugar.',
    featured: true,
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: juice.id,
    name: 'Watermelon Juice',
    slug: 'watermelon-juice',
    naira: 2000,
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: parfait.id,
    name: 'Greek Yoghurt Parfait',
    slug: 'greek-yoghurt-parfait',
    naira: 3500,
    description: 'Yoghurt, granola and seasonal fruit.',
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: bread.id,
    name: 'Banana Bread (slice)',
    slug: 'banana-bread-slice',
    naira: 1500,
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: snacks.id,
    name: 'Chicken Pie',
    slug: 'chicken-pie',
    naira: 1200,
  });
  await upsertProduct({
    section: 'CAFE',
    categoryId: snacks.id,
    name: 'Samosa (2 pcs)',
    slug: 'samosa-2pcs',
    naira: 1000,
  });

  // ---- Restaurant ----
  const naijaBreakfast = await upsertCategory(
    'RESTAURANT',
    'Nigerian Breakfast',
    'nigerian-breakfast',
    1,
  );
  const fullEnglish = await upsertCategory(
    'RESTAURANT',
    'Full English Breakfast',
    'full-english-breakfast',
    2,
  );
  const americanBreakfast = await upsertCategory(
    'RESTAURANT',
    'American Breakfast',
    'american-breakfast',
    3,
  );
  const protein = await upsertCategory('RESTAURANT', 'Protein', 'protein', 4);
  const others = await upsertCategory('RESTAURANT', 'Rice & Others', 'rice-and-others', 5);

  const yamEgg = await upsertProduct({
    section: 'RESTAURANT',
    categoryId: naijaBreakfast.id,
    name: 'Yam with Sauce',
    slug: 'yam-with-sauce',
    naira: 5500,
    description: 'Boiled yam served with your choice of sauce.',
    featured: true,
  });
  await addOption(yamEgg.id, {
    name: 'Sauce',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    values: {
      create: [
        { label: 'Egg Sauce', isDefault: true },
        { label: 'Fish Sauce', priceDeltaKobo: nairaToKobo(1000) },
        { label: 'Chicken Sauce', priceDeltaKobo: nairaToKobo(1500) },
        { label: 'Liver Sauce', priceDeltaKobo: nairaToKobo(1000) },
      ],
    },
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: fullEnglish.id,
    name: 'Full English Breakfast',
    slug: 'full-english-breakfast',
    naira: 9500,
    description: 'Eggs, sausage, bacon, beans, toast, grilled tomato.',
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: americanBreakfast.id,
    name: 'American Breakfast',
    slug: 'american-breakfast',
    naira: 9000,
    description: 'Pancakes, eggs, sausage, hash browns, syrup.',
  });

  const grilledChicken = await upsertProduct({
    section: 'RESTAURANT',
    categoryId: protein.id,
    name: 'Grilled Chicken',
    slug: 'grilled-chicken',
    naira: 4500,
    description: 'Quarter chicken, grilled or peppered.',
    featured: true,
  });
  await addOption(grilledChicken.id, {
    name: 'Style',
    required: true,
    minSelect: 1,
    maxSelect: 1,
    values: {
      create: [
        { label: 'Grilled', isDefault: true },
        { label: 'Fried' },
        { label: 'Peppered', priceDeltaKobo: nairaToKobo(500) },
      ],
    },
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: protein.id,
    name: 'Peppered Fish',
    slug: 'peppered-fish',
    naira: 6500,
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: others.id,
    name: 'Jollof Rice',
    slug: 'jollof-rice',
    naira: 3500,
    description: 'Smoky party-style jollof.',
    featured: true,
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: others.id,
    name: 'Fried Rice',
    slug: 'fried-rice',
    naira: 3500,
  });
  await upsertProduct({
    section: 'RESTAURANT',
    categoryId: others.id,
    name: 'Rice & Stew',
    slug: 'rice-and-stew',
    naira: 3200,
  });

  // eslint-disable-next-line no-console
  console.log(
    '✅ Development seed complete. Sign in at /login as admin@fadiva.example or stock@fadiva.example.',
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
