import { PrismaClient } from '@prisma/client';
import { runtimeDatabaseUrl } from './database-url';

/**
 * Single PrismaClient per process. In dev, hot-reload would otherwise spawn a
 * new client on every change; in production, each separately bundled route
 * would open a pool of its own.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl: runtimeDatabaseUrl(process.env),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

globalForPrisma.prisma = prisma;
