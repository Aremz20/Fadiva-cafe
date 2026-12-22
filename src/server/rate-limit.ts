import 'server-only';
import { createHmac } from 'node:crypto';
import { headers } from 'next/headers';
import { env } from '@/env';
import { prisma } from '@/lib/prisma';

/**
 * Fixed-window rate limiter kept in Postgres.
 *
 * Every serverless instance shares the same counters, which an in-memory Map
 * can't do. One statement both counts and decides, so parallel requests can't
 * slip through between a read and a write. Volumes here (sign-in, checkout,
 * order lookup) are far too small for this to load the database.
 *
 * Keys are HMACs, so the table never holds an IP address or an email.
 */
export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: Date;
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const id = createHmac('sha256', env.AUTH_SECRET).update(key).digest('base64url');
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  try {
    const [row] = await prisma.$queryRaw<{ count: number; resetAt: Date }[]>`
      INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
      VALUES (${id}, 1, ${resetAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count"   = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimitBucket"."resetAt" END
      RETURNING "count", "resetAt"`;
    const count = row?.count ?? limit + 1;
    return { ok: count <= limit, remaining: Math.max(0, limit - count), resetAt: row?.resetAt ?? resetAt };
  } catch (err) {
    // No database, no counting. Everything these limits protect needs the
    // database too, so refusing costs nothing and never leaves a gap.
    console.error('[rate-limit] store unavailable', err instanceof Error ? err.message : err);
    return { ok: false, remaining: 0, resetAt };
  }
}

/**
 * The address the request really came from.
 *
 * Vercel sets x-real-ip / x-forwarded-for itself and discards whatever the
 * client sent. Elsewhere the client can put anything at the START of
 * x-forwarded-for; only the LAST entry was added by our own proxy.
 */
export function clientIpFrom(h: Headers, onVercel = Boolean(process.env.VERCEL)): string {
  if (onVercel) {
    return h.get('x-real-ip')?.trim() || h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  }
  return h.get('x-forwarded-for')?.split(',').at(-1)?.trim() || h.get('x-real-ip')?.trim() || 'unknown';
}

export async function clientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

const MINUTE = 60_000;

/**
 * Per-address limits are generous on purpose: Nigerian mobile networks put many
 * customers behind one address. The tight limits are per account and per order.
 */
export const limits = {
  checkout: async () => rateLimit(`checkout:ip:${await clientIp()}`, 40, 10 * MINUTE),
  cartQuote: async () => rateLimit(`quote:ip:${await clientIp()}`, 240, 10 * MINUTE),
  payment: async (orderId: string) =>
    allOf([
      rateLimit(`pay:ip:${await clientIp()}`, 60, 10 * MINUTE),
      rateLimit(`pay:order:${orderId}`, 12, 10 * MINUTE),
    ]),
  paymentReturn: async (reference: string) => rateLimit(`return:${reference}`, 30, 10 * MINUTE),
  login: async (email: string) =>
    allOf([
      rateLimit(`login:ip:${await clientIp()}`, 40, 15 * MINUTE),
      rateLimit(`login:email:${email.toLowerCase()}`, 8, 15 * MINUTE),
    ]),
  track: async (orderNumber: string) =>
    allOf([
      rateLimit(`track:ip:${await clientIp()}`, 30, 10 * MINUTE),
      rateLimit(`track:order:${orderNumber.toUpperCase()}`, 8, 10 * MINUTE),
    ]),
  join: async () => rateLimit(`join:ip:${await clientIp()}`, 20, 15 * MINUTE),
  upload: async (userId: string) => rateLimit(`upload:${userId}`, 60, 10 * MINUTE),
};

async function allOf(checks: Promise<RateLimitResult>[]): Promise<{ ok: boolean }> {
  const results = await Promise.all(checks);
  return { ok: results.every((r) => r.ok) };
}
