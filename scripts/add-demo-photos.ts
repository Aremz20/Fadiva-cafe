/**
 * Puts stock photos on the SAMPLE items of a test site that was filled before
 * the photos existed. Real items, and samples that already have a picture, are
 * left alone. Refuses to run when live payments are switched on.
 */
import { PrismaClient } from '@prisma/client';
import { addDemoPhotos } from '../prisma/demo-catalog';

const prisma = new PrismaClient();

async function main() {
  if (process.env.PAYMENT_ENV === 'live') throw new Error('Sample photos are not for a live shop.');
  console.log(`Added photos to ${await addDemoPhotos(prisma)} sample items.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
