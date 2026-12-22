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
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { nairaToKobo } from '../src/lib/money';
import { seedDemoCatalog } from './demo-catalog';

requireLocalDatabase('The development seed');

const prisma = new PrismaClient();

// `||`, not `??`: copying .env.example leaves these set to an empty string, which
// used to create accounts nobody could sign in to.
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!Admin1';
const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD || 'ChangeMe!Staff1';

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
      // Flat fee locally, so online payment of a delivery order can be exercised too.
      deliveryFeeByLocation: false,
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

  await seedDemoCatalog(prisma);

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
