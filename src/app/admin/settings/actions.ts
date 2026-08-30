'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth-helpers';
import { nairaToKobo } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { SETTINGS_ID } from '@/server/settings';

const schema = z.object({
  businessName: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(120),
  supportEmail: z.string().trim().email(),
  supportPhone: z.string().trim().max(40),
  addressText: z.string().trim().max(300),
  packagingFeeNaira: z.coerce.number().min(0).max(1_000_000),
  deliveryFeeNaira: z.coerce.number().min(0).max(10_000_000),
  deliveryEnabled: z.coerce.boolean().default(false),
  pickupEnabled: z.coerce.boolean().default(false),
  pricesSubjectToChangeNote: z.string().trim().max(300),
});

export interface SettingsFormState {
  ok?: boolean;
  error?: string;
}

export async function saveSettings(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const user = await requireAdmin();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the form.' };
  const d = parsed.data;

  await prisma.settings.upsert({
    where: { id: SETTINGS_ID },
    update: {
      businessName: d.businessName,
      tagline: d.tagline,
      supportEmail: d.supportEmail,
      supportPhone: d.supportPhone,
      addressText: d.addressText,
      packagingFeeKobo: nairaToKobo(d.packagingFeeNaira),
      deliveryFeeFlatKobo: nairaToKobo(d.deliveryFeeNaira),
      deliveryEnabled: d.deliveryEnabled,
      pickupEnabled: d.pickupEnabled,
      pricesSubjectToChangeNote: d.pricesSubjectToChangeNote,
    },
    create: {
      businessName: d.businessName,
      tagline: d.tagline,
      supportEmail: d.supportEmail,
      supportPhone: d.supportPhone,
      addressText: d.addressText,
      packagingFeeKobo: nairaToKobo(d.packagingFeeNaira),
      deliveryFeeFlatKobo: nairaToKobo(d.deliveryFeeNaira),
      deliveryEnabled: d.deliveryEnabled,
      pickupEnabled: d.pickupEnabled,
      pricesSubjectToChangeNote: d.pricesSubjectToChangeNote,
    },
  });

  await prisma.auditLog.create({
    data: { actorId: user.id, action: 'settings.updated', entity: 'Settings', entityId: SETTINGS_ID },
  });
  revalidatePath('/admin/settings');
  revalidatePath('/checkout');
  return { ok: true };
}
