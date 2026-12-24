/** Settings hold several phone numbers or Instagram names in one box, separated by commas. */
export function splitList(value: string | null | undefined): string[] {
  return (value ?? '').split(/[,;\n]/).map((v) => v.trim()).filter(Boolean);
}

/** Instagram names however they were typed: "@name", "name" or the profile's address. */
export function handles(value: string | null | undefined): string[] {
  return splitList(value).map((v) => v.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, ''));
}
