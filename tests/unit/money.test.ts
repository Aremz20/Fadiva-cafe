import { describe, expect, it } from 'vitest';
import { formatNaira, koboToNaira, nairaToKobo, sumKobo } from '@/lib/money';

describe('nairaToKobo', () => {
  it('converts whole naira', () => {
    expect(nairaToKobo(1500)).toBe(150000);
  });

  it('rounds float artefacts to the nearest kobo', () => {
    expect(nairaToKobo(19.99)).toBe(1999);
    expect(nairaToKobo(0.1 + 0.2)).toBe(30);
  });

  it('throws on non-finite input', () => {
    expect(() => nairaToKobo(Number.NaN)).toThrow(RangeError);
  });
});

describe('koboToNaira', () => {
  it('round-trips', () => {
    expect(koboToNaira(nairaToKobo(2350.5))).toBe(2350.5);
  });

  it('rejects non-integer kobo', () => {
    expect(() => koboToNaira(100.5)).toThrow(RangeError);
  });
});

describe('formatNaira', () => {
  it('formats with symbol, thousands separators and 2dp', () => {
    expect(formatNaira(123456)).toBe('₦1,234.56');
    expect(formatNaira(150000000)).toBe('₦1,500,000.00');
  });

  it('pads the kobo remainder', () => {
    expect(formatNaira(150005)).toBe('₦1,500.05');
    expect(formatNaira(150050)).toBe('₦1,500.50');
  });

  it('honours options', () => {
    expect(formatNaira(150000, { decimals: false })).toBe('₦1,500');
    expect(formatNaira(150000, { symbol: false })).toBe('1,500.00');
  });

  it('handles zero and negatives', () => {
    expect(formatNaira(0)).toBe('₦0.00');
    expect(formatNaira(-2500)).toBe('-₦25.00');
  });

  it('rejects non-integer kobo', () => {
    expect(() => formatNaira(12.34)).toThrow(RangeError);
  });
});

describe('sumKobo', () => {
  it('sums integer amounts', () => {
    expect(sumKobo([100, 250, 3000])).toBe(3350);
  });

  it('throws if any amount is not integer kobo', () => {
    expect(() => sumKobo([100, 2.5])).toThrow(RangeError);
  });
});
