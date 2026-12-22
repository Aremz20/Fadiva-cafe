import { FulfillmentType, OrderChannel, OrderStatus, PaymentProviderKind, PaymentStatus, Section } from '@prisma/client';
import { parseBusinessDate } from '@/lib/business-time';

/**
 * Filters arrive from the address bar. Anything that isn't a value we know is
 * dropped, so a mistyped link shows an unfiltered list instead of an error page.
 */
function oneOf<T extends string>(values: Record<string, T>, raw: string | null | undefined): T | undefined {
  return Object.values(values).find((v) => v === raw);
}

export const parseSection = (v?: string | null) => oneOf(Section, v);
export const parseOrderStatus = (v?: string | null) => oneOf(OrderStatus, v);
export const parseFulfillment = (v?: string | null) => oneOf(FulfillmentType, v);
export const parseProvider = (v?: string | null) => oneOf(PaymentProviderKind, v);
export const parsePaymentStatus = (v?: string | null) => oneOf(PaymentStatus, v);
export const parseChannel = (v?: string | null) => oneOf(OrderChannel, v);
export const parsePage = (v?: string | null) => Math.min(10_000, Math.max(1, Math.trunc(Number(v)) || 1));
export const parseSearch = (v?: string | null) => (typeof v === 'string' ? v.trim().slice(0, 100) || undefined : undefined);

export function parseRange(from?: string | null, to?: string | null) {
  return { from: parseBusinessDate(from, 'start'), to: parseBusinessDate(to, 'end') };
}

/** Rebuild a query string from known keys only (repeated keys arrive as arrays). */
export function cleanQuery(
  sp: Record<string, string | string[] | undefined>,
  overrides: Record<string, string> = {},
): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...overrides })) {
    const value = Array.isArray(v) ? v[0] : v;
    if (value) out.set(k, value);
  }
  return out.toString();
}
