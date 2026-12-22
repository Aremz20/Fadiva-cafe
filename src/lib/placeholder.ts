/**
 * Seeded contact details are obvious placeholders (…@fadiva.example,
 * +234 000…, "Placeholder Avenue"). They must never be shown to customers as
 * if they were real.
 */
export function isPlaceholder(value: string | null | undefined): boolean {
  const v = (value ?? '').trim();
  return v === '' || /\.example\b|placeholder|000\s*000/i.test(v);
}

export function realOrNull(value: string | null | undefined): string | null {
  return isPlaceholder(value) ? null : value!.trim();
}
