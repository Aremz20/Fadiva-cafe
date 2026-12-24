import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeRefreshed } from '@/components/cart/use-cart-refresh';
import { clampQty, makeLineKey, withKey, type CartLine } from '@/lib/cart-store';
import { checkoutSchema } from '@/lib/checkout-schema';
import { contentSecurityPolicy } from '@/lib/csp';
import { csvCell, toCsv } from '@/lib/csv';
import { ACCESS_TOKEN_PATTERN, newAccessToken, randomCode } from '@/lib/ids';
import { isUsableImageUrl } from '@/lib/image-url';
import { canTransition, nextStatuses, ORDER_STATUSES } from '@/lib/order-status';
import { toInternationalDigits } from '@/lib/phone';
import { isPlaceholder } from '@/lib/placeholder';
import { maskPrivate, sentryOptions } from '@/lib/sentry';
import { handles, splitList } from '@/lib/contact-list';
import { runtimeDatabaseUrl } from '@/lib/database-url';
import { whatsappLink, whatsappOrderMessage } from '@/lib/whatsapp';
import { ImageError, processProductImage, sniffImage } from '@/server/images';
import { clientIpFrom } from '@/server/rate-limit';
import { objectKey } from '@/server/storage/key';

vi.mock('@/app/(storefront)/checkout/actions', () => ({ refreshCart: vi.fn() }));
vi.mock('@/auth', () => ({ auth: vi.fn() }));

describe('order status rules', () => {
  it('no one can choose RECEIVED: it means paid', () => {
    for (const from of ORDER_STATUSES) {
      for (const how of ['DELIVERY', 'PICKUP'] as const) expect(canTransition(from, 'RECEIVED', how)).toBe(false);
    }
  });
  it('sends delivery and pickup orders down different paths, and finished orders nowhere', () => {
    expect(nextStatuses('READY', 'DELIVERY')).toContain('OUT_FOR_DELIVERY');
    expect(nextStatuses('READY', 'PICKUP')).toContain('READY_FOR_PICKUP');
    for (const done of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) expect(nextStatuses(done, 'PICKUP')).toEqual([]);
  });
});

describe('WhatsApp message', () => {
  const order = {
    orderNumber: 'FDV-20261222-K7M3Q', fulfillmentType: 'DELIVERY' as const, totalKobo: 1_370_000,
    items: [{ quantity: 2, name: 'Yam & Sauce', options: ['Fish'], lineTotalKobo: 1_300_000 }],
  };
  it('has the order number, items and estimate', () => {
    const text = whatsappOrderMessage(order);
    expect(text).toContain('FDV-20261222-K7M3Q');
    expect(text).toContain('2 × Yam & Sauce (Fish): ₦13,000');
    expect(text).toContain('Estimated total: ₦13,700');
    expect(text).toMatch(/confirm what's available and the final amount/);
  });
  it('says delivery is still to be added when the fee is not known', () => {
    const text = whatsappOrderMessage({ ...order, deliveryFeePending: true });
    expect(text).toContain('Estimated total: ₦13,700, plus delivery');
    expect(text).toContain('the delivery fee and the final amount');
  });
  it('leaves out customer details even when handed the whole order', () => {
    const everything = { ...order, customerName: 'Ada Obi', guestEmail: 'ada@example.com', guestPhone: '08031234567', deliveryLine1: '5 Example Road', accessToken: 'SECRET' };
    const link = decodeURIComponent(whatsappLink('2348012345678', whatsappOrderMessage(everything)));
    expect(link).not.toMatch(/Ada|example|0803|SECRET/);
    expect(link.startsWith('https://wa.me/2348012345678?text=')).toBe(true);
  });
  it('stays a sensible length for a huge order', () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ quantity: 1, name: `Item number ${i} with a long name`, options: [], lineTotalKobo: 100 }));
    const link = whatsappLink('2348012345678', whatsappOrderMessage({ ...order, items }));
    expect(link.length).toBeLessThan(6000);
    expect(decodeURIComponent(link)).toContain('and 35 more');
  });
});

it.each([
  ['0803 123 4567', '2348031234567'], ['+234 803 123 4567', '2348031234567'], ['+234 0803 123 4567', '2348031234567'],
  ['2348031234567', '2348031234567'], ['8031234567', '2348031234567'], ['+44 20 7946 0958', '442079460958'], ['0044 20 7946 0958', '442079460958'],
  ['0803', null], ['+234 000 000 0000', null], ['call me', null], ['', null],
])('reads the phone number %s as %s', (input, digits) => {
  expect(toInternationalDigits(input)).toBe(digits);
});

describe('checkout form', () => {
  const good = {
    items: [{ productId: 'p', quantity: 1 }], customerName: 'Ada Obi', email: 'ada@example.com', phone: '08031234567',
    fulfillmentType: 'DELIVERY', delivery: { line1: '5 Example Road', city: 'Lagos' },
  };
  it('accepts a normal order and defaults to paying online', () => {
    expect(checkoutSchema.parse(good).method).toBe('ONLINE');
  });
  it.each([
    [{ items: [] }], [{ items: [{ productId: 'p', quantity: 0 }] }], [{ items: [{ productId: 'p', quantity: 1.5 }] }], [{ items: [{ productId: 'p', quantity: 100 }] }],
    [{ items: Array.from({ length: 61 }, () => ({ productId: 'p', quantity: 1 })) }], [{ email: 'nope' }], [{ phone: '123' }], [{ customerName: ' ' }],
    [{ delivery: undefined }], [{ fulfillmentType: 'PICKUP' }], [{ method: 'FREE' }], [{ customerNote: 'x'.repeat(501) }],
  ])('refuses %j', (change) => {
    expect(checkoutSchema.safeParse({ ...good, ...change }).success).toBe(false);
  });
});

describe('cart', () => {
  const item = (over: Partial<CartLine> = {}): CartLine =>
    withKey({ productId: 'p1', slug: 's', section: 'cafe', name: 'Tea', unitPriceKobo: 100, optionsTotalKobo: 0, selectedOptions: [], quantity: 2, ...over });

  it('keeps the same product with different options apart', () => {
    expect(makeLineKey('p', [{ valueId: 'b' }, { valueId: 'a' }])).toBe(makeLineKey('p', [{ valueId: 'a' }, { valueId: 'b' }]));
    expect(makeLineKey('p', [{ valueId: 'a' }])).not.toBe(makeLineKey('p', []));
  });
  it('keeps quantities between 1, the stock left and 99', () => {
    expect([clampQty(0), clampQty(500), clampQty(9, 4), clampQty(2.7), clampQty(Number.NaN)]).toEqual([1, 99, 4, 2, 1]);
  });
  it('explains what changed after checking with the shop', () => {
    const lines = [item(), item({ productId: 'p2', name: 'Rice', quantity: 5 }), item({ productId: 'p3', name: 'Cake' }), item({ productId: 'p4', name: 'Milk' })];
    const { key: _k, ...tea } = lines[0]!;
    const { lines: next, notices } = mergeRefreshed(lines, [
      { ok: true, line: { ...tea, unitPriceKobo: 150 } },
      { ok: false, reason: 'out_of_stock', available: 3, message: 'Only 3 left' },
      { ok: false, reason: 'unavailable', message: '"Cake" is currently unavailable.' },
      { ok: true, line: { ...lines[3]! } },
    ]);
    expect(next.map((l) => [l.name, l.quantity])).toEqual([['Tea', 2], ['Rice', 3], ['Milk', 2]]);
    expect(notices).toEqual([
      'Tea is now ₦1.50 each (was ₦1.00).',
      'Only 3 of Rice left, so we changed your quantity.',
      '"Cake" is currently unavailable. We took it out of your cart.',
    ]);
  });
});

describe('CSV', () => {
  it('disarms formulas in text typed by customers, but leaves numbers alone', () => {
    for (const bad of ['=1+1', '+234', '-2', '@SUM', '\tx']) expect(csvCell(bad).replace(/^"/, '').startsWith("'")).toBe(true);
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv(['a'], [['x,"y"\nz']])).toBe('\uFEFFa\r\n"x,""y""\nz"');
  });
});

describe('Content-Security-Policy', () => {
  it('only runs scripts with the nonce, and never eval in production', () => {
    const csp = contentSecurityPolicy({ nonce: 'N', dev: false, https: true, imageHost: 'img.fadiva.org' });
    expect(csp).toContain("script-src 'self' 'nonce-N' 'strict-dynamic';");
    expect(csp.match(/script-src[^;]*/)![0]).not.toMatch(/unsafe/);
    expect(csp).toContain("img-src 'self' data: blob: https://img.fadiva.org");
    expect(csp).toContain("frame-ancestors 'none'");
  });
  it('ignores a malformed image host instead of injecting it', () => {
    expect(contentSecurityPolicy({ nonce: 'N', dev: false, imageHost: "x; script-src *" })).not.toContain('script-src *');
  });
});

it('trusts only the address our own proxy wrote down', () => {
  const spoofed = new Headers({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9', 'x-real-ip': '9.9.9.9' });
  expect(clientIpFrom(spoofed, false)).toBe('9.9.9.9');
  expect(clientIpFrom(spoofed, true)).toBe('9.9.9.9');
  expect(clientIpFrom(new Headers(), false)).toBe('unknown');
});

it('order tokens are long, random and URL-safe', () => {
  const tokens = Array.from({ length: 50 }, newAccessToken);
  expect(new Set(tokens).size).toBe(50);
  for (const t of tokens) expect(t).toMatch(ACCESS_TOKEN_PATTERN);
  expect('FDV-20261222-K7M3Q').not.toMatch(ACCESS_TOKEN_PATTERN);
  expect(randomCode(200)).toMatch(/^[2-9A-HJ-NP-TV-Z]+$/);
});

it('masks order links, emails and tokens before anything goes to Sentry', () => {
  const token = newAccessToken();
  expect(maskPrivate(`GET https://x.org/order/${token}?a=1 for ada@example.com`)).toBe('GET https://x.org/order/[token]?a=1 for [email]');
  const event = sentryOptions('https://k@o1.ingest.sentry.io/1').beforeSend({
    user: { ip: '1.1.1.1' }, request: { url: `https://x.org/join?token=abc`, cookies: { a: 'b' }, data: 'body' }, extra: { nested: [`/order/${token}`] },
  });
  expect(JSON.stringify(event)).not.toMatch(new RegExp(`${token}|abc|cookies|body|1\\.1\\.1\\.1`));
});

it.each([
  ['/uploads/products/cafe/a-1.webp', true], ['/images/a.png', true], ['https://img.fadiva.org/a.webp', true], ['http://img.fadiva.org/a.webp', false],
  ['https://evil.example/a.png', false], ['https://img.fadiva.org.evil.example/a.png', false], ['/uploads/../../etc/passwd', false], ['javascript:alert(1)', false], ['//evil.example/a', false],
])('image address %s usable: %s', (url, ok) => {
  expect(isUsableImageUrl(url, 'img.fadiva.org')).toBe(ok);
});

it('knows seeded placeholders from real details', () => {
  for (const p of ['', null, 'hello@fadiva.example', '+234 000 000 0000', '123 Placeholder Avenue']) expect(isPlaceholder(p)).toBe(true);
  for (const r of ['hello@fadiva.com', '0803 123 4567', '12 Admiralty Way']) expect(isPlaceholder(r)).toBe(false);
});

describe('photos', () => {
  const photo = (w: number, h: number) =>
    sharp({ create: { width: w, height: h, channels: 3, background: '#c9973a' } }).withExif({ IFD0: { Copyright: 'SECRET-EXIF' } }).jpeg().toBuffer();

  it('come out as WebP, no larger than 1600px, without the hidden data', async () => {
    const out = await processProductImage(await photo(3000, 1500));
    expect(sniffImage(out)).toBe('webp');
    expect(await sharp(out).metadata()).toMatchObject({ width: 1600, height: 800 });
    expect(out.includes('SECRET-EXIF')).toBe(false);
  });
  it('are refused when they are something else, too big or broken', async () => {
    const enc = new TextEncoder();
    for (const bad of [enc.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), enc.encode('GIF89a..........'), new Uint8Array(0), new Uint8Array(5 * 1024 * 1024)]) {
      await expect(processProductImage(bad)).rejects.toBeInstanceOf(ImageError);
    }
    await expect(processProductImage((await photo(50, 50)).subarray(0, 200))).rejects.toBeInstanceOf(ImageError);
  });
  it('get storage names that cannot climb out of their folder', () => {
    expect(objectKey('../../etc', '../../passwd.webp')).toMatch(/^\.?-?.*etc\/[0-9a-f-]{36}-passwd\.webp$/);
    expect(objectKey('products/cafe', 'My Photo (1).webp')).not.toMatch(/\.\.|\s|\(/);
  });
});

describe('search engines', () => {
  afterEach(() => vi.unstubAllEnvs());
  const rulesFor = async (url: string, vercelEnv = 'production') => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', url);
    vi.stubEnv('VERCEL_ENV', vercelEnv);
    return (await import('@/app/robots')).default().rules;
  };

  it('may index the shop on its own domain, and nothing else', async () => {
    expect(await rulesFor('https://shop.example')).toMatchObject({ allow: '/' });
    expect(await rulesFor('https://fadiva-cafe.vercel.app')).toEqual({ userAgent: '*', disallow: '/' });
    expect(await rulesFor('https://shop.example', 'preview')).toEqual({ userAgent: '*', disallow: '/' });
  });
});

it('connects through the pooled database address when there is one', () => {
  const direct = 'postgres://u:p@db.example:5432/postgres?sslmode=require';
  expect(runtimeDatabaseUrl({ DATABASE_URL: direct })).toBe(direct);
  const url = new URL(runtimeDatabaseUrl({ DATABASE_URL: direct, DATABASE_URL_POOLED: direct.replace('db.', 'pooled.db.') })!);
  expect(url.hostname).toBe('pooled.db.example');
  expect(Object.fromEntries(url.searchParams)).toEqual({ sslmode: 'require', pgbouncer: 'true', connection_limit: '5' });
});

it('reads several phone numbers and Instagram names from one box', () => {
  expect(splitList('09163545000, +234 902 259 6596,')).toEqual(['09163545000', '+234 902 259 6596']);
  expect(handles('@fadivas.abj, https://www.instagram.com/fadiva.ltd/?hl=en')).toEqual(['fadivas.abj', 'fadiva.ltd']);
  expect(handles('')).toEqual([]);
});
