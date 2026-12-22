import { createHash, timingSafeEqual } from 'node:crypto';

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/** Constant-time comparison of two hex digests. */
export function safeEqualHex(a: string, b: string): boolean {
  const [x, y] = [a.trim().toLowerCase(), b.trim().toLowerCase()];
  if (!x || x.length !== y.length || !/^[0-9a-f]+$/.test(y) || x.length % 2 !== 0) return false;
  return timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(y, 'hex'));
}

/** Monnify works in Naira (major units); we store kobo. */
export function koboToNairaNumber(kobo: number): number {
  return Math.round(kobo) / 100;
}
export function nairaNumberToKobo(naira: number): number {
  return Math.round(naira * 100);
}

/**
 * Providers are inconsistent about types: Monnify's transaction endpoint
 * returns `"amountPaid": "100.00"` (a string) while its webhooks send a number.
 * Accept both, and nothing else.
 */
export function parseAmount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  return null;
}
export function parseNairaToKobo(value: unknown): number | null {
  const n = parseAmount(value);
  return n == null ? null : nairaNumberToKobo(n);
}
export function parseKobo(value: unknown): number | null {
  const n = parseAmount(value);
  return n != null && Number.isInteger(n) ? n : null;
}

/** The verified amount must be exactly what we asked for. Kobo are integers, so no tolerance. */
export function amountMatches(expectedKobo: number, paidKobo: number | null): boolean {
  return paidKobo != null && Number.isInteger(paidKobo) && expectedKobo === paidKobo;
}

/** fetch() with a deadline, so a slow provider cannot hang a checkout or webhook. */
export async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15_000): Promise<Response> {
  return fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
}
