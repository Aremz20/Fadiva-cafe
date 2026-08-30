import { createHash } from 'node:crypto';

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/** Monnify works in Naira (major units); we store kobo. */
export function koboToNairaNumber(kobo: number): number {
  return Math.round(kobo) / 100;
}
export function nairaNumberToKobo(naira: number): number {
  return Math.round(naira * 100);
}

/**
 * Amount-tampering guard. Monnify's own docs flag altered requests as a known
 * risk: after verifying, confirm the paid amount matches what we asked for.
 * A small tolerance (1 kobo) absorbs rounding on the provider side.
 */
export function amountMatches(expectedKobo: number, paidKobo: number | null): boolean {
  if (paidKobo == null) return false;
  return Math.abs(expectedKobo - paidKobo) <= 1;
}
