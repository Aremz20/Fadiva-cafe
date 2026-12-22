/**
 * One admin and one supermarket staff sign-in for a test site. The passwords are
 * never in the repo: only their bcrypt hashes are passed in as environment
 * variables. Does nothing if any administrator exists, and refuses live payments.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.PAYMENT_ENV === 'live') throw new Error('Demo sign-ins are not for a live shop.');
  const adminHash = process.env.DEMO_ADMIN_PASSWORD_HASH;
  const staffHash = process.env.DEMO_STAFF_PASSWORD_HASH;
  if (!adminHash?.startsWith('$2') || !staffHash?.startsWith('$2')) {
    throw new Error('Set DEMO_ADMIN_PASSWORD_HASH and DEMO_STAFF_PASSWORD_HASH to bcrypt hashes.');
  }
  if ((await prisma.user.count({ where: { role: 'ADMIN' } })) > 0) {
    console.log('An administrator already exists; no demo sign-ins added.');
    return;
  }
  await prisma.user.createMany({
    data: [
      { email: 'admin@demo.example', name: 'Demo Admin', role: 'ADMIN', passwordHash: adminHash },
      {
        email: 'staff@demo.example',
        name: 'Demo Supermarket Staff',
        role: 'STAFF',
        sectionScopes: ['SUPERMARKET'],
        passwordHash: staffHash,
      },
    ],
  });
  console.log('Added the demo administrator and staff sign-ins.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
