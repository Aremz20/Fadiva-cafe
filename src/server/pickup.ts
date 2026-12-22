import { addMinutes, isAfter } from 'date-fns';
import { addBusinessDays, businessDayKey, businessTimeOn, formatBusiness, inBusinessTz } from '@/lib/business-time';
import { prisma } from '@/lib/prisma';

export interface DayHours {
  open: string; // "08:00"
  close: string; // "20:00"
}
export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type DayKey = (typeof DAY_KEYS)[number];
export type OpeningHours = Partial<Record<DayKey, DayHours | null>>;

/** Days ahead a customer can book. Page and server check must agree. */
export const PICKUP_DAYS_AHEAD = 3;

export interface PickupSlot {
  /** ISO string, passed straight back in the checkout payload. */
  value: string;
  label: string; // "Today, 2:30 PM"
}

export async function getActivePickupLocations() {
  return prisma.pickupLocation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
}

function parseTime(value: string): [number, number] | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h <= 23 && min <= 59 ? [h, min] : null;
}

/**
 * Bookable slots for the next `days` days from a location's opening hours,
 * honouring lead time and slot interval. All wall-clock times are Lagos time.
 */
export function generatePickupSlots(
  hours: OpeningHours,
  opts: { leadTimeMinutes: number; slotIntervalMinutes: number; days?: number; now?: Date },
): PickupSlot[] {
  const now = opts.now ?? new Date();
  const earliest = addMinutes(now, opts.leadTimeMinutes);
  const step = Math.max(5, opts.slotIntervalMinutes);
  const slots: PickupSlot[] = [];

  for (let d = 0; d < (opts.days ?? PICKUP_DAYS_AHEAD); d++) {
    const day = addBusinessDays(now, d);
    const dayHours = hours[DAY_KEYS[inBusinessTz(day).getDay()]!];
    const open = dayHours ? parseTime(dayHours.open) : null;
    const close = dayHours ? parseTime(dayHours.close) : null;
    if (!open || !close) continue;

    const closeAt = businessTimeOn(day, close[0], close[1]);
    for (let cursor = businessTimeOn(day, open[0], open[1]); !isAfter(cursor, closeAt); cursor = addMinutes(cursor, step)) {
      if (!isAfter(cursor, earliest)) continue;
      const isToday = businessDayKey(cursor) === businessDayKey(now);
      slots.push({
        value: cursor.toISOString(),
        label: `${isToday ? 'Today' : formatBusiness(cursor, 'EEE d MMM')}, ${formatBusiness(cursor, 'h:mm a')}`,
      });
    }
  }
  return slots;
}

/** Validate that a chosen slot is one we'd actually offer (anti-tamper). */
export function isValidPickupSlot(
  iso: string,
  hours: OpeningHours,
  opts: { leadTimeMinutes: number; slotIntervalMinutes: number; now?: Date },
): boolean {
  // Someone who took a while on the form keeps a slot that was fine when they
  // opened it, so allow a little less notice than we advertise.
  const lenient = { ...opts, leadTimeMinutes: Math.max(0, opts.leadTimeMinutes - 15) };
  const wanted = new Date(iso).getTime();
  return generatePickupSlots(hours, lenient).some((s) => new Date(s.value).getTime() === wanted);
}
