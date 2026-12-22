import { TZDate } from '@date-fns/tz';
import { addDays, format, startOfDay } from 'date-fns';

/**
 * Fadiva trades in Lagos. Vercel runs in UTC. Every "today", opening hour and
 * printed time goes through this module so the two never get mixed up.
 */
export const BUSINESS_TZ = 'Africa/Lagos';

export function inBusinessTz(date: Date = new Date()): TZDate {
  return new TZDate(date.getTime(), BUSINESS_TZ);
}

/** `format()` from date-fns, but always in Lagos time. */
export function formatBusiness(date: Date, pattern: string): string {
  return format(inBusinessTz(date), pattern);
}

/** Midnight in Lagos for the day that contains `date`, as a real instant. */
export function startOfBusinessDay(date: Date = new Date()): Date {
  return new Date(startOfDay(inBusinessTz(date)).getTime());
}

export function addBusinessDays(date: Date, days: number): Date {
  return new Date(addDays(inBusinessTz(date), days).getTime());
}

/** Calendar key such as "2026-12-22" for the Lagos day that contains `date`. */
export function businessDayKey(date: Date = new Date()): string {
  return formatBusiness(date, 'yyyy-MM-dd');
}

/** The instant a Lagos wall-clock time happens on the Lagos day of `day`. */
export function businessTimeOn(day: Date, hours: number, minutes: number): Date {
  const d = inBusinessTz(day);
  return new Date(
    new TZDate(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes, 0, 0, BUSINESS_TZ).getTime(),
  );
}

/**
 * Turn a `YYYY-MM-DD` filter value into an instant at the start (or the last
 * millisecond) of that Lagos day. Returns undefined for anything malformed, so
 * a hand-edited URL never reaches the database as an Invalid Date.
 */
export function parseBusinessDate(value: string | null | undefined, edge: 'start' | 'end'): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return undefined;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const start = new TZDate(y, m - 1, d, 0, 0, 0, 0, BUSINESS_TZ);
  if (Number.isNaN(start.getTime()) || start.getMonth() !== m - 1 || start.getDate() !== d) return undefined;
  if (edge === 'start') return new Date(start.getTime());
  return new Date(addDays(start, 1).getTime() - 1);
}
