/**
 * Money helpers.
 *
 * All monetary amounts in Fadiva are stored and passed around as **integer kobo**
 * (₦1 = 100 kobo). This avoids floating-point rounding bugs in order totals,
 * which the brief calls out as the costliest kind. Conversion to/from a
 * human-facing Naira number only happens at the edges (form input, display).
 */

export const KOBO_PER_NAIRA = 100;

/** Convert a Naira amount (possibly fractional, e.g. from an admin form) to integer kobo. */
export function nairaToKobo(naira: number): number {
  if (!Number.isFinite(naira)) throw new RangeError(`nairaToKobo: not a finite number: ${naira}`);
  // Round to the nearest kobo to absorb float artefacts like 19.99 * 100 = 1998.9999.
  return Math.round(naira * KOBO_PER_NAIRA);
}

/** Convert integer kobo back to a Naira number. Use only for display / API payloads that expect Naira. */
export function koboToNaira(kobo: number): number {
  assertIntegerKobo(kobo);
  return kobo / KOBO_PER_NAIRA;
}

export function assertIntegerKobo(kobo: number): asserts kobo is number {
  if (!Number.isInteger(kobo)) {
    throw new RangeError(`Expected integer kobo, received: ${kobo}`);
  }
}

export interface FormatNairaOptions {
  /** Show the ".00" decimal part. Default: true. */
  decimals?: boolean;
  /** Include the ₦ symbol. Default: true. */
  symbol?: boolean;
}

/**
 * Format integer kobo as a Naira string with thousands separators, e.g.
 * `formatNaira(123456)` -> "₦1,234.56"
 * `formatNaira(150000, { decimals: false })` -> "₦1,500"
 */
export function formatNaira(kobo: number, options: FormatNairaOptions = {}): string {
  const { decimals = true, symbol = true } = options;
  assertIntegerKobo(kobo);

  const negative = kobo < 0;
  const abs = Math.abs(kobo);
  const naira = Math.trunc(abs / KOBO_PER_NAIRA);
  const remainder = abs % KOBO_PER_NAIRA;

  const nairaStr = naira.toLocaleString('en-NG');
  const body = decimals ? `${nairaStr}.${remainder.toString().padStart(2, '0')}` : nairaStr;

  return `${negative ? '-' : ''}${symbol ? '₦' : ''}${body}`;
}

/** Sum a list of kobo amounts, guarding that every entry is an integer. */
export function sumKobo(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => {
    assertIntegerKobo(amount);
    return total + amount;
  }, 0);
}
