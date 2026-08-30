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
  packagingFeeKobo: number;
  deliveryFeeFlatKobo: number;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  pricesSubjectToChangeNote: string;
}

const DEFAULTS: EffectiveSettings = {
  businessName: 'Fadiva',
  tagline: 'Supermarket & Café',
  supportEmail: 'hello@fadiva.example',
  supportPhone: '',
  addressText: '',
  packagingFeeKobo: 20000,
  deliveryFeeFlatKobo: 150000,
  deliveryEnabled: true,
  pickupEnabled: true,
  pricesSubjectToChangeNote:
    'Prices are subject to change. A flat packaging fee applies to food orders.',
};

export async function getSettings(): Promise<EffectiveSettings> {
  const row = await prisma.settings.findUnique({ where: { id: SETTINGS_ID } }).catch(() => null);
  if (!row) return DEFAULTS;
  return {
    businessName: row.businessName,
    tagline: row.tagline,
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone,
    addressText: row.addressText,
    packagingFeeKobo: row.packagingFeeKobo,
    deliveryFeeFlatKobo: row.deliveryFeeFlatKobo,
    deliveryEnabled: row.deliveryEnabled,
    pickupEnabled: row.pickupEnabled,
    pricesSubjectToChangeNote: row.pricesSubjectToChangeNote,
  };
}
