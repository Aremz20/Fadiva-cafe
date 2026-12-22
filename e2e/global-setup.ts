import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

export default async function globalSetup() {
  const url = process.env.DATABASE_URL!;
  if (!/_test$/.test(new URL(url).pathname)) throw new Error('E2E_DATABASE_URL must name a database ending in _test.');
  const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { stdio: 'pipe', env: process.env });

  run('npx', ['prisma', 'migrate', 'deploy']);
  const prisma = new PrismaClient();
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  await prisma.$disconnect();
  run('npx', ['tsx', 'prisma/seed.ts']);
}
