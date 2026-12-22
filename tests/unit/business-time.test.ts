import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addBusinessDays, businessDayKey, formatBusiness, parseBusinessDate, startOfBusinessDay } from '@/lib/business-time';
import { newOrderNumber } from '@/server/orders';
import { generatePickupSlots, isValidPickupSlot, type OpeningHours } from '@/server/pickup';

// Whatever clock the server runs on, the answers must be Lagos answers.
describe.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])('with the server set to %s', (tz) => {
  const original = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = tz;
  });
  afterAll(() => {
    process.env.TZ = original;
  });

  // 23:30 UTC on the 21st is already 00:30 on the 22nd in Lagos.
  const lateNight = new Date('2026-12-21T23:30:00Z');

  it('rolls the day over at midnight in Lagos', () => {
    expect(businessDayKey(lateNight)).toBe('2026-12-22');
    expect(businessDayKey(new Date('2026-12-21T22:59:59Z'))).toBe('2026-12-21');
    expect(startOfBusinessDay(lateNight).toISOString()).toBe('2026-12-21T23:00:00.000Z');
    expect(addBusinessDays(startOfBusinessDay(lateNight), -1).toISOString()).toBe('2026-12-20T23:00:00.000Z');
    expect(newOrderNumber(lateNight)).toMatch(/^FDV-20261222-/);
  });

  it('prints Lagos times', () => {
    expect(formatBusiness(new Date('2026-12-22T13:05:00Z'), 'EEE d MMM, h:mm a')).toBe('Tue 22 Dec, 2:05 PM');
  });

  it('reads date filters as whole Lagos days', () => {
    expect(parseBusinessDate('2026-12-22', 'start')!.toISOString()).toBe('2026-12-21T23:00:00.000Z');
    expect(parseBusinessDate('2026-12-22', 'end')!.toISOString()).toBe('2026-12-22T22:59:59.999Z');
    for (const bad of ['', null, '2026-02-30', '22/12/2026', '2026-13-01', "'; DROP TABLE"]) {
      expect(parseBusinessDate(bad, 'start')).toBeUndefined();
    }
  });

  describe('pickup times', () => {
    const hours: OpeningHours = { tue: { open: '08:00', close: '10:00' }, wed: null, thu: { open: '09:00', close: '09:30' } };
    const opts = { leadTimeMinutes: 45, slotIntervalMinutes: 30 };

    it('follow Lagos opening hours, notice and closed days', () => {
      const now = new Date('2026-12-22T07:00:00Z'); // Tuesday 08:00 in Lagos
      const slots = generatePickupSlots(hours, { ...opts, now });
      expect(slots.map((s) => s.label)).toEqual(['Today, 9:00 AM', 'Today, 9:30 AM', 'Today, 10:00 AM', 'Thu 24 Dec, 9:00 AM', 'Thu 24 Dec, 9:30 AM']);
      expect(slots[0]!.value).toBe('2026-12-22T08:00:00.000Z');
    });

    it('are checked on the server: only offered times, with a little grace', () => {
      const at = (iso: string, now: string) => isValidPickupSlot(iso, hours, { ...opts, now: new Date(now) });
      expect(at('2026-12-22T08:00:00.000Z', '2026-12-22T07:10:00Z')).toBe(true);
      expect(at('2026-12-22T08:00:00.000Z', '2026-12-22T07:25:00Z')).toBe(true); // took ten minutes over the form
      expect(at('2026-12-22T08:00:00.000Z', '2026-12-22T07:45:00Z')).toBe(false);
      expect(at('2026-12-22T08:10:00.000Z', '2026-12-22T07:00:00Z')).toBe(false);
      expect(at('2026-12-23T08:00:00.000Z', '2026-12-22T07:00:00Z')).toBe(false);
      expect(at('2027-01-05T08:00:00.000Z', '2026-12-22T07:00:00Z')).toBe(false);
    });
  });
});
