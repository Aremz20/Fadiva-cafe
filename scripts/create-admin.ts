/**
 * Create the first administrator, on any database, without a shared password.
 * Prints a one-time link; the person opens it and chooses their own.
 *
 *   npm run admin:create -- owner@example.com
 *
 * Also the way back in if every administrator is locked out.
 */
import './load-env';
import { z } from 'zod';
import { prisma } from '../src/lib/prisma';
import { createAccessLink } from '../src/server/staff-access';

async function main() {
  const email = z.email().safeParse(process.argv[2]?.trim().toLowerCase());
  if (!email.success) {
    console.error('Usage: npm run admin:create -- owner@example.com');
    process.exitCode = 1;
    return;
  }
  const { link } = await createAccessLink({ email: email.data, role: 'ADMIN', sectionScopes: [], invitedById: null });
  await prisma.auditLog.create({ data: { action: 'staff.admin_link_from_cli', entity: 'StaffInvite', meta: { email: email.data } } });
  console.log(`\nOne-time administrator link for ${email.data} (works once, expires in 7 days):\n\n  ${link}\n`);
  console.log('Send it privately. Anyone who opens it first becomes the administrator.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
