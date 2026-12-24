'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { handles } from '@/lib/contact-list';
import { checkbox, done, failed, text, type ActionState } from '@/lib/action-state';
import { requireAdmin } from '@/lib/auth-helpers';
import { nairaToKobo } from '@/lib/money';
import { prisma } from '@/lib/prisma';
import { DAY_KEYS, type OpeningHours } from '@/server/pickup';
import { SETTINGS_ID } from '@/server/settings';

const naira = (label: string, max: number) =>
  z.coerce
    .number(`Enter the ${label}`)
    .min(0, `The ${label} can't be negative`)
    .max(max, `The ${label} looks too high`)
    .transform(nairaToKobo);

const settingsSchema = z.object({
  businessName: z.string().min(1, 'Enter the business name').max(120),
  tagline: z.string().max(120),
  legalName: z.string().max(200),
  supportEmail: z.string().pipe(z.email('Enter a valid support email')),
  supportPhone: z.string().max(120),
  instagram: z
    .string()
    .max(120)
    .transform((v) => handles(v).join(', '))
    .refine((v) => handles(v).every((h) => /^[\w.]{1,30}$/.test(h)), 'Enter Instagram names only, such as fadivas.abj'),
  addressText: z.string().max(300),
  openingHoursText: z.string().max(300),
  packagingFeeKobo: naira('packaging fee', 1_000_000),
  deliveryFeeFlatKobo: naira('delivery fee', 1_000_000),
  deliveryEstimateText: z.string().max(200),
  pricesSubjectToChangeNote: z.string().max(300),
  bankName: z.string().max(80),
  bankAccountName: z.string().max(120),
  bankAccountNumber: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^(\d{10})?$/, 'The account number must be 10 digits')),
  orderAlertEmails: z
    .string()
    .max(1000)
    .transform((v) => v.split(/[\s,;]+/).filter(Boolean))
    .pipe(z.array(z.email('Check the order alert email addresses')).max(10, 'Use at most 10 alert addresses'))
    .transform((v) => v.join(', ')),
});

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = settingsSchema.safeParse({
    businessName: text(formData, 'businessName'),
    tagline: text(formData, 'tagline'),
    legalName: text(formData, 'legalName'),
    supportEmail: text(formData, 'supportEmail'),
    supportPhone: text(formData, 'supportPhone'),
    addressText: text(formData, 'addressText'),
    instagram: text(formData, 'instagram'),
    openingHoursText: text(formData, 'openingHoursText'),
    packagingFeeKobo: formData.get('packagingFeeNaira') || undefined,
    deliveryFeeFlatKobo: formData.get('deliveryFeeNaira') || undefined,
    deliveryEstimateText: text(formData, 'deliveryEstimateText'),
    pricesSubjectToChangeNote: text(formData, 'pricesSubjectToChangeNote'),
    bankName: text(formData, 'bankName'),
    bankAccountName: text(formData, 'bankAccountName'),
    bankAccountNumber: text(formData, 'bankAccountNumber'),
    orderAlertEmails: text(formData, 'orderAlertEmails', 1000),
  });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Please check the form.');

  const data = {
    ...parsed.data,
    deliveryFeeByLocation: checkbox(formData, 'deliveryFeeByLocation'),
    deliveryEnabled: checkbox(formData, 'deliveryEnabled'),
    pickupEnabled: checkbox(formData, 'pickupEnabled'),
    whatsappCheckoutEnabled: checkbox(formData, 'whatsappCheckoutEnabled'),
    manualPaymentsEnabled: checkbox(formData, 'manualPaymentsEnabled'),
  };
  if (!data.deliveryEnabled && !data.pickupEnabled) {
    return failed('Keep delivery or pickup on. With both off, nobody can check out.');
  }

  if (data.deliveryEnabled && data.deliveryFeeByLocation && !data.whatsappCheckoutEnabled) {
    return failed('Delivery fees by location are agreed on WhatsApp. Turn WhatsApp orders on, or use one flat fee.');
  }

  const bank = [data.bankName, data.bankAccountName, data.bankAccountNumber];
  if (bank.some(Boolean) && !bank.every(Boolean)) {
    return failed('Fill in the bank, account name and account number, or leave all three empty.');
  }

  const before = await prisma.settings.findUnique({ where: { id: SETTINGS_ID } });
  const changed = Object.entries(data)
    .filter(([k, v]) => before?.[k as keyof typeof before] !== v)
    .map(([k]) => k);
  await prisma.$transaction([
    prisma.settings.upsert({ where: { id: SETTINGS_ID }, update: data, create: { id: SETTINGS_ID, ...data } }),
    prisma.auditLog.create({
      data: { actorId: admin.id, action: 'settings.updated', entity: 'Settings', entityId: SETTINGS_ID, meta: {
          changed,
          // Where customers' money goes: keep a trail of every change to it.
          ...(changed.some((k) => k.startsWith('bank'))
            ? {
                bankFrom: before ? `${before.bankName} ${before.bankAccountNumber}`.trim() : '',
                bankTo: `${data.bankName} ${data.bankAccountNumber}`.trim(),
              }
            : {}),
        },
      },
    }),
  ]);
  revalidatePath('/', 'layout');
  return done('Settings saved.');
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const pickupSchema = z.object({
  name: z.string().min(2, 'Enter a name for this location').max(120),
  line1: z.string().min(3, 'Enter the street address').max(160),
  line2: z.string().max(160),
  city: z.string().min(2, 'Enter the city').max(80),
  phone: z.string().max(40),
  slotIntervalMinutes: z.coerce.number().int().min(10, 'Use at least 10 minutes between slots').max(240),
  leadTimeMinutes: z.coerce.number().int().min(0).max(2880),
});

/** Create or update a pickup location, including its weekly opening hours. */
export async function savePickupLocation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = pickupSchema.safeParse({
    name: text(formData, 'name'),
    line1: text(formData, 'line1'),
    line2: text(formData, 'line2'),
    city: text(formData, 'city'),
    phone: text(formData, 'phone'),
    slotIntervalMinutes: formData.get('slotIntervalMinutes'),
    leadTimeMinutes: formData.get('leadTimeMinutes'),
  });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? 'Please check the form.');

  const openingHours: OpeningHours = {};
  for (const day of DAY_KEYS) {
    if (!checkbox(formData, `open:${day}`)) {
      openingHours[day] = null;
      continue;
    }
    const open = text(formData, `from:${day}`, 5);
    const close = text(formData, `to:${day}`, 5);
    if (!TIME.test(open) || !TIME.test(close) || open >= close) {
      return failed('Each open day needs an opening time that is earlier than its closing time.');
    }
    openingHours[day] = { open, close };
  }

  const id = text(formData, 'id', 64);
  const data = {
    ...parsed.data,
    line2: parsed.data.line2 || null,
    phone: parsed.data.phone || null,
    openingHours: openingHours as object,
    isActive: checkbox(formData, 'isActive'),
  };
  if (id) {
    const { count } = await prisma.pickupLocation.updateMany({ where: { id }, data });
    if (count === 0) return failed('This location no longer exists.');
  } else {
    await prisma.pickupLocation.create({ data });
  }
  await prisma.auditLog.create({
    data: {
      actorId: admin.id,
      action: id ? 'pickup.updated' : 'pickup.created',
      entity: 'PickupLocation',
      entityId: id || null,
      meta: { name: data.name },
    },
  });
  revalidatePath('/admin/settings');
  revalidatePath('/checkout');
  return done(id ? 'Location saved.' : 'Location added.');
}
