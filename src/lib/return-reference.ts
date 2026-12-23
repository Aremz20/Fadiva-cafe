/**
 * Our payment reference from the address a provider sent the customer back to.
 *
 * Monnify blindly appends "?paymentReference=…" to a return address that already
 * has a query, so `ref` arrives as "OURS?paymentReference=OURS". Others repeat
 * the parameter. Either way, ours is what comes first.
 */
export function returnReference(ref: string | string[] | undefined): string | null {
  const first = (Array.isArray(ref) ? ref[0] : ref)?.split('?')[0]?.trim();
  return first && first.length <= 100 ? first : null;
}
