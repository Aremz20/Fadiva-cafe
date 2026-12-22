/**
 * Import this FIRST in any script. Next.js reads .env by itself; plain Node
 * doesn't, and src/env.ts checks the variables the moment it is imported.
 */
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file (CI, or variables set by the shell): use what is there.
}

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres', 'host.docker.internal']);

export function databaseHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? '').hostname;
  } catch {
    return '(not set)';
  }
}
export function isLocalDatabase(): boolean {
  return LOCAL.has(databaseHost());
}

/** Stop scripts that create or delete test data from ever touching a real database. */
export function requireLocalDatabase(what: string): void {
  if (isLocalDatabase() && process.env.NODE_ENV !== 'production') return;
  console.error(`✋ ${what} only runs against a local database. DATABASE_URL points at ${databaseHost()}.`);
  process.exit(1);
}
