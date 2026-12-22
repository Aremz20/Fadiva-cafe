import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv, mockAllowed } from '@/env';
import { TEST_ENV } from '../helpers/env';

/** A configuration production should accept. */
const PROD = {
  ...TEST_ENV,
  NODE_ENV: 'production',
  VERCEL_ENV: 'production',
  NEXT_PUBLIC_APP_URL: 'https://fadiva.example.org',
  DATABASE_URL: 'postgresql://u:p@db.prisma.io:5432/postgres?sslmode=require',
  AUTH_SECRET: 'q8Zr0vJt1Xw5Lk2Np7Hs4Bd9Fg6Cy3Ma+/=',
  PAYMENTS_MOCK: '0',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('mock payments can never run in production', () => {
  it.each([
    ['sandbox', {}],
    ['live', { PAYMENT_ENV: 'live', MONNIFY_API_KEY: 'MK_PROD_X' }],
    ['a plain `next start` that is not on Vercel', { VERCEL_ENV: undefined }],
    ['a Vercel preview', { VERCEL_ENV: 'preview' }],
    ['a deployment that claims NODE_ENV=development', { NODE_ENV: 'development' }],
  ])('refuses to start: %s', (_name, extra) => {
    expect(() => loadEnv({ ...PROD, PAYMENTS_MOCK: '1', ...extra })).toThrow(/PAYMENTS_MOCK=1 is for local development only/);
  });

  it('and stays off even if that check were bypassed', () => {
    const base = { PAYMENTS_MOCK: true, PAYMENT_ENV: 'sandbox', NODE_ENV: 'production' } as const;
    expect(mockAllowed(base)).toBe(false);
    expect(mockAllowed({ ...base, PAYMENT_ENV: 'live', NODE_ENV: 'development' })).toBe(false);
    expect(mockAllowed({ ...base, NODE_ENV: 'development' })).toBe(true);
  });

  it('importing the app config fails, so the server never comes up', async () => {
    for (const [k, v] of Object.entries({ ...PROD, PAYMENTS_MOCK: '1' })) vi.stubEnv(k, v);
    vi.resetModules();
    await expect(import('@/env')).rejects.toThrow(/Refusing to start/);
  });

  it('a mock provider cannot be built, and the mock pay action is a 404', async () => {
    for (const [k, v] of Object.entries(PROD)) vi.stubEnv(k, v);
    vi.resetModules();
    const { MockPaymentProvider } = await import('@/server/payments/mock');
    expect(() => new MockPaymentProvider('OPAY')).toThrow(/not available/);
    expect((await import('@/server/payments/registry')).paymentsAreMocked).toBe(false);
    const { decideMockPayment } = await import('@/app/(storefront)/checkout/mock/actions');
    await expect(decideMockPayment('OPAY', 'ANY-REFERENCE', 'success')).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

describe('production configuration', () => {
  it('accepts a sound one', () => {
    expect(loadEnv(PROD).PAYMENTS_MOCK).toBe(false);
  });

  it.each([
    ['a placeholder secret', { AUTH_SECRET: 'replace-with-openssl-rand-base64-32' }, /AUTH_SECRET/],
    ['a short secret', { AUTH_SECRET: 'q8Zr0vJt1Xw5Lk2Np7' }, /AUTH_SECRET/],
    ['http', { NEXT_PUBLIC_APP_URL: 'http://fadiva.example.org' }, /https/],
    ['localhost on Vercel', { NEXT_PUBLIC_APP_URL: 'http://localhost:3000' }, /localhost/],
    ['a local database', { DATABASE_URL: 'postgresql://u:p@localhost:5432/x' }, /local database/],
    ['a test key in live mode', { PAYMENT_ENV: 'live' }, /test key/],
    ['a live key in sandbox mode', { MONNIFY_API_KEY: 'MK_PROD_ABC' }, /production key/],
    ['email switched on without a key', { NOTIFICATIONS_EMAIL_DRIVER: 'resend', RESEND_FROM: 'a@fadiva.org' }, /RESEND_API_KEY/],
    ['half-configured storage', { STORAGE_DRIVER: 's3', S3_BUCKET: 'b' }, /S3_ENDPOINT/],
    ['a short cron secret', { CRON_SECRET: 'abc' }, /CRON_SECRET/],
  ])('refuses %s', (_name, extra, message) => {
    expect(() => loadEnv({ ...PROD, ...extra })).toThrow(message);
  });

  it('lists every problem at once', () => {
    expect(() => loadEnv({ ...PROD, PAYMENTS_MOCK: '1', AUTH_SECRET: 'changeme-changeme' })).toThrow(/PAYMENTS_MOCK[\s\S]*AUTH_SECRET/);
  });

  it('does not get in the way of local development', () => {
    expect(loadEnv({ ...TEST_ENV, NODE_ENV: 'development', PAYMENTS_MOCK: '1' }).PAYMENTS_MOCK).toBe(true);
  });
});

it('tidies the WhatsApp number and rejects one without a country code', () => {
  const parse = (v: string) => loadEnv({ ...TEST_ENV, WHATSAPP_ORDER_NUMBER: v }).WHATSAPP_ORDER_NUMBER;
  expect(parse('+234 801 234-5678')).toBe('2348012345678');
  expect(parse('')).toBe('');
  expect(() => parse('08012345678')).toThrow(/WHATSAPP_ORDER_NUMBER/);
});
