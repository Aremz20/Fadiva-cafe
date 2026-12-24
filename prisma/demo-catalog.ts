/** Sample items for every section, shared by the local seed and the test site. */
import type { PrismaClient, Prisma, Section } from '@prisma/client';
import { nairaToKobo } from '../src/lib/money';

/** Section, address and name of every sample item. */
export const DEMO_ITEMS: readonly (readonly [Section, string, string])[] = [
  ['SUPERMARKET', 'long-grain-rice-5kg', 'Long Grain Rice'],
  ['SUPERMARKET', 'vegetable-oil-3l', 'Vegetable Oil'],
  ['SUPERMARKET', 'spaghetti-500g', 'Spaghetti'],
  ['SUPERMARKET', 'ripe-plantain-bunch', 'Ripe Plantain'],
  ['SUPERMARKET', 'tomatoes-1kg', 'Tomatoes'],
  ['SUPERMARKET', 'liquid-detergent-1l', 'Liquid Detergent'],
  ['SUPERMARKET', 'toilet-roll-9pack', 'Toilet Roll (9 pack)'],
  ['SUPERMARKET', 'bottled-water-crate', 'Bottled Water (crate)'],
  ['CAFE', 'tea', 'Tea'],
  ['CAFE', 'fresh-orange-juice', 'Fresh Orange Juice'],
  ['CAFE', 'watermelon-juice', 'Watermelon Juice'],
  ['CAFE', 'greek-yoghurt-parfait', 'Greek Yoghurt Parfait'],
  ['CAFE', 'chicken-pie', 'Chicken Pie'],
  ['CAFE', 'samosa-2pcs', 'Samosa (2 pcs)'],
  ['BAKERY', 'banana-bread-slice', 'Banana Bread (slice)'],
  ['RESTAURANT', 'yam-with-sauce', 'Yam with Sauce'],
  ['RESTAURANT', 'full-english-breakfast', 'Full English Breakfast'],
  ['RESTAURANT', 'american-breakfast', 'American Breakfast'],
  ['RESTAURANT', 'grilled-chicken', 'Grilled Chicken'],
  ['RESTAURANT', 'peppered-fish', 'Peppered Fish'],
  ['RESTAURANT', 'jollof-rice', 'Jollof Rice'],
  ['RESTAURANT', 'fried-rice', 'Fried Rice'],
  ['RESTAURANT', 'rice-and-stew', 'Rice & Stew'],
];

/** Stock photo for a sample item (sources: docs/PHOTO_SOURCES.md). */
const demoPhoto = (slug: string) => `/images/demo/${slug}.webp`;

/**
 * Gives sample items that have no picture yet their stock photo. Matches on the
 * sample's section, address and name together, so a real item is never touched.
 */
export async function addDemoPhotos(prisma: PrismaClient): Promise<number> {
  let added = 0;
  for (const [section, slug, name] of DEMO_ITEMS) {
    const { count } = await prisma.product.updateMany({
      where: { section, slug, name, imageUrl: null },
      data: { imageUrl: demoPhoto(slug) },
    });
    added += count;
  }
  return added;
}

/**
 * Gives a test site seeded before the bakery existed its bakery: moves the
 * sample banana bread out of the café and adds a butter loaf. Matches samples
 * by address and name together, so a real item is never touched.
 */
export async function addDemoBakery(prisma: PrismaClient): Promise<void> {
  const bread = await prisma.category.upsert({
    where: { section_slug: { section: 'BAKERY', slug: 'bread' } },
    update: {},
    create: { section: 'BAKERY', name: 'Bread', slug: 'bread', sortOrder: 1 },
  });
  await prisma.product.updateMany({
    where: { section: 'CAFE', slug: 'banana-bread-slice', name: 'Banana Bread (slice)' },
    data: { section: 'BAKERY', categoryId: bread.id },
  });
  await prisma.product.upsert({
    where: { section_slug: { section: 'BAKERY', slug: 'butter-bread' } },
    update: {},
    create: {
      section: 'BAKERY',
      categoryId: bread.id,
      name: 'Butter Bread',
      slug: 'butter-bread',
      description: 'A soft family loaf.',
      priceKobo: nairaToKobo(2800),
      isFeatured: true,
    },
  });
  // The café's own bread category, once nothing is left in it.
  await prisma.category.updateMany({
    where: { section: 'CAFE', slug: 'bread', products: { none: {} } },
    data: { isActive: false },
  });
}

export async function seedDemoCatalog(prisma: PrismaClient) {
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
        imageUrl: DEMO_ITEMS.some(([, slug]) => slug === input.slug) ? demoPhoto(input.slug) : null,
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
  const snacks = await upsertCategory('CAFE', 'Snacks', 'snacks', 4);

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

  // ---- Bakery ----
  const bread = await upsertCategory('BAKERY', 'Bread', 'bread', 1);
  await upsertProduct({
    section: 'BAKERY',
    categoryId: bread.id,
    name: 'Banana Bread (slice)',
    slug: 'banana-bread-slice',
    naira: 1500,
  });
  await addDemoBakery(prisma);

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
}
