/**
 * Normalise a phone number to digits with country code (no plus), which is what
 * both Termii and wa.me expect. Nigerian local formats are upgraded to 234…;
 * anything we cannot make sense of returns null rather than a wrong number.
 */
export function toInternationalDigits(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  if (trimmed.startsWith('+')) {
    // already international
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  } else if (digits.length === 10 && /^[789]/.test(digits)) {
    digits = `234${digits}`;
  }

  // +234 0803… is a common slip: drop the trunk zero.
  if (digits.startsWith('2340') && digits.length === 14) digits = `234${digits.slice(4)}`;
  if (digits.startsWith('234')) return /^234[789]\d{9}$/.test(digits) ? digits : null;
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}
