import { prisma } from '@/lib/prisma';

/**
 * Settings singleton accessor. Falls back to sane defaults if the row is
 * missing (e.g. before the seed has run) so pages never hard-crash.
 */
export const SETTINGS_ID = 'singleton';

export interface EffectiveSettings {
  businessName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  addressText: string;
  instagram: string;
  openingHoursText: string;
  legalName: string;
  packagingFeeKobo: number;
  deliveryFeeFlatKobo: number;
  deliveryFeeByLocation: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  deliveryEstimateText: string;
  pricesSubjectToChangeNote: string;
  orderAlertEmails: string;
  whatsappCheckoutEnabled: boolean;
  manualPaymentsEnabled: boolean;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
}

const DEFAULTS: EffectiveSettings = {
  businessName: 'Fadiva',
  tagline: 'Supermarket & Café',
  supportEmail: 'hello@fadiva.example',
  supportPhone: '',
  addressText: '',
  instagram: '',
  openingHoursText: '',
  legalName: '',
  packagingFeeKobo: 20000,
  deliveryFeeFlatKobo: 150000,
  deliveryFeeByLocation: true,
  deliveryEnabled: true,
  pickupEnabled: true,
  deliveryEstimateText: 'Typically 45–90 minutes after payment is confirmed, during opening hours.',
  pricesSubjectToChangeNote: 'Prices are subject to change. A flat packaging fee applies to food orders.',
  orderAlertEmails: '',
  whatsappCheckoutEnabled: true,
  manualPaymentsEnabled: false,
  bankName: '',
  bankAccountName: '',
  bankAccountNumber: '',
};

export async function getSettings(): Promise<EffectiveSettings> {
  const row = await prisma.settings.findUnique({ where: { id: SETTINGS_ID } });
  if (!row) return DEFAULTS;
  return Object.fromEntries(
    (Object.keys(DEFAULTS) as (keyof EffectiveSettings)[]).map((key) => [key, row[key]]),
  ) as unknown as EffectiveSettings;
}

/**
 * For the site chrome (footer, legal pages): a database hiccup should not take
 * down a page that only wants a phone number. Never use this for money.
 */
export async function getDisplaySettings(): Promise<EffectiveSettings> {
  return getSettings().catch(() => DEFAULTS);
}
