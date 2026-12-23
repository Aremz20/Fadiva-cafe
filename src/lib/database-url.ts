/**
 * Where the running site connects. On serverless hosting every instance opens
 * its own connections, so a direct address runs out ("too many connections")
 * with only a few visitors. Prefer the host's pooled address and keep each
 * instance small. Migrations use DIRECT_DATABASE_URL and never come through here.
 */
export function runtimeDatabaseUrl(env: Record<string, string | undefined>): string | undefined {
  if (!env.DATABASE_URL_POOLED) return env.DATABASE_URL;
  const url = new URL(env.DATABASE_URL_POOLED);
  // Transaction-mode pooler: Prisma must not rely on prepared statements surviving.
  if (!url.searchParams.has('pgbouncer')) url.searchParams.set('pgbouncer', 'true');
  if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', '5');
  return url.toString();
}
