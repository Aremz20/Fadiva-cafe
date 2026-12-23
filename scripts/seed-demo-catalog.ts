/**
 * Fills an EMPTY shop with sample items so a test site can be clicked through.
 * Unlike `db:seed` it creates no sign-ins and no contact details, so it may run
 * against a hosted test database. It does nothing once any item exists, and it
 * refuses to run when live payments are switched on.
 */
import { PrismaClient } from '@prisma/client';
import { seedDemoCatalog } from '../prisma/demo-catalog';

const prisma = new PrismaClient();

async function main() {
  if (process.env.PAYMENT_ENV === 'live') throw new Error('Sample items are not for a live shop.');
  if ((await prisma.product.count()) > 0) {
    console.log('The shop already has items; no sample items added.');
    return;
  }
  await seedDemoCatalog(prisma);
  if ((await prisma.pickupLocation.count()) === 0) {
    const day = { open: '08:00', close: '20:00' };
    await prisma.pickupLocation.create({
      data: {
        name: 'Sample pickup point',
        line1: 'Sample address, not a real location',
        city: 'Lagos',
        openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
      },
    });
  }
  console.log(`Added ${await prisma.product.count()} sample items.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
