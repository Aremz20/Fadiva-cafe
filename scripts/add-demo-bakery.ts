/** Test sites only: gives an older sample shop its bakery. See addDemoBakery(). */
import { PrismaClient } from '@prisma/client';
import { addDemoBakery } from '../prisma/demo-catalog';

const prisma = new PrismaClient();

async function main() {
  if (process.env.PAYMENT_ENV === 'live') throw new Error('Sample items are not for a live shop.');
  await addDemoBakery(prisma);
  console.log('The sample bakery is ready.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
