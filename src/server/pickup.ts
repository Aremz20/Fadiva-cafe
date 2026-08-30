import { addMinutes, format, isAfter, set } from 'date-fns';
import { prisma } from '@/lib/prisma';

export interface DayHours {
  open: string; // "08:00"
  close: string; // "20:00"
}
export type OpeningHours = Partial<Record<'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat', DayHours | null>>;

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export interface PickupSlot {
  /** ISO string, passed straight back in the checkout payload. */
  value: string;
  label: string; // "Today, 2:30 PM"
}

export async function getActivePickupLocations() {
  return prisma.pickupLocation.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
}

/**
 * Generate bookable slots for the next `days` days from a location's opening
 * hours, honouring the lead time and slot interval.
 */
export function generatePickupSlots(
  hours: OpeningHours,
  opts: { leadTimeMinutes: number; slotIntervalMinutes: number; days?: number; now?: Date },
): PickupSlot[] {
  const now = opts.now ?? new Date();
  const earliest = addMinutes(now, opts.leadTimeMinutes);
  const days = opts.days ?? 3;
  const slots: PickupSlot[] = [];

  for (let d = 0; d < days; d++) {
    const day = addMinutes(set(now, { hours: 12, minutes: 0, seconds: 0, milliseconds: 0 }), d * 24 * 60);
    const key = DAY_KEYS[day.getDay()]!;
    const dayHours = hours[key];
    if (!dayHours) continue;

    const [openH, openM] = dayHours.open.split(':').map(Number);
    const [closeH, closeM] = dayHours.close.split(':').map(Number);
    let cursor = set(day, { hours: openH ?? 0, minutes: openM ?? 0, seconds: 0, milliseconds: 0 });
    const closeAt = set(day, { hours: closeH ?? 0, minutes: closeM ?? 0, seconds: 0, milliseconds: 0 });

    // Round the opening time up to the next slot boundary.
    const stepMs = Math.max(1, opts.slotIntervalMinutes) * 60_000;
    cursor = new Date(Math.ceil(cursor.getTime() / stepMs) * stepMs);

    while (!isAfter(cursor, closeAt)) {
      if (isAfter(cursor, earliest)) {
        const isToday = cursor.toDateString() === now.toDateString();
        slots.push({
          value: cursor.toISOString(),
          label: `${isToday ? 'Today' : format(cursor, 'EEE d MMM')}, ${format(cursor, 'h:mm a')}`,
        });
      }
      cursor = addMinutes(cursor, opts.slotIntervalMinutes);
    }
  }
  return slots;
}

/** Validate that a chosen slot is one we'd actually offer (anti-tamper). */
export function isValidPickupSlot(
  iso: string,
  hours: OpeningHours,
  opts: { leadTimeMinutes: number; slotIntervalMinutes: number },
): boolean {
  const slots = generatePickupSlots(hours, { ...opts, days: 5 });
  return slots.some((s) => s.value === iso);
}
