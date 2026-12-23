import { z } from 'zod';

/**
 * Central, validated environment access. Import `env` from here instead of
 * reading `process.env` directly so a missing/unsafe value fails fast at boot
 * with a clear message rather than deep inside a request.
 *
 * `src/instrumentation.ts` imports this module, so an unsafe production
 * configuration stops the server from starting at all.
 *
 * Only server code should import this module.
 */

const flag = z
  .enum(['', '0', '1'])
  .default('0')
  .transform((v) => v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  NEXT_PUBLIC_APP_URL: z.url(),

  DATABASE_URL: z.string().min(1),
  DIRECT_DATABASE_URL: z.string().min(1).optional(),
  /** Used by the running site when present; see src/lib/database-url.ts. */
  DATABASE_URL_POOLED: z.string().min(1).optional(),

  AUTH_SECRET: z.string().min(16),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_ENDPOINT: z.string().default(''),
  S3_REGION: z.string().default(''),
  S3_BUCKET: z.string().default(''),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),
  S3_PUBLIC_HOST: z.string().default(''),

  NOTIFICATIONS_EMAIL_DRIVER: z.enum(['console', 'resend']).default('console'),
  NOTIFICATIONS_SMS_DRIVER: z.enum(['console', 'termii']).default('console'),
  RESEND_API_KEY: z.string().default(''),
  RESEND_FROM: z.string().default('Fadiva <orders@fadiva.example>'),
  TERMII_API_KEY: z.string().default(''),
  TERMII_SENDER_ID: z.string().default('Fadiva'),
  TERMII_BASE_URL: z.url().default('https://api.ng.termii.com'),
  TERMII_CHANNEL: z.enum(['dnd', 'generic']).default('dnd'),

  // The attendant's WhatsApp Business number: digits only, with country code
  // (2348012345678). Blank switches WhatsApp checkout off.
  WHATSAPP_ORDER_NUMBER: z
    .string()
    .default('')
    .transform((v) => v.replace(/[\s+()-]/g, ''))
    .refine((v) => v === '' || /^[1-9]\d{9,14}$/.test(v), {
      message: 'must be digits with the country code, e.g. 2348012345678',
    }),

  // Shared secret for /api/cron/maintenance (Vercel Cron sends it for you).
  CRON_SECRET: z.string().default(''),

  PAYMENT_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  // Local development only: replaces the real provider HTTP with a simulated
  // hosted checkout. Production refuses to start with this set (see below).
  PAYMENTS_MOCK: flag,

  OPAY_BASE_URL_SANDBOX: z.url().default('https://testapi.opaycheckout.com'),
  OPAY_BASE_URL_LIVE: z.url().default('https://liveapi.opaycheckout.com'),
  OPAY_MERCHANT_ID: z.string().default(''),
  OPAY_PUBLIC_KEY: z.string().default(''),
  OPAY_PRIVATE_KEY: z.string().default(''),

  MONNIFY_BASE_URL_SANDBOX: z.url().default('https://sandbox.monnify.com'),
  MONNIFY_BASE_URL_LIVE: z.url().default('https://api.monnify.com'),
  MONNIFY_API_KEY: z.string().default(''),
  MONNIFY_SECRET_KEY: z.string().default(''),
  MONNIFY_CONTRACT_CODE: z.string().default(''),
});

export type Env = z.infer<typeof schema>;

const PLACEHOLDER_SECRET = /replace-with|change-?me|local-dev|test-secret|example/i;

function isLocalHost(hostname: string): boolean {
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname);
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * Rules that make a production start unsafe. Returned as a list so one failed
 * boot shows everything that needs fixing.
 */
export function productionProblems(e: Env, raw: Record<string, string | undefined> = {}): string[] {
  // Any Vercel deployment (preview included), but not `vercel dev` on a laptop.
  const deployed = raw.VERCEL_ENV ? raw.VERCEL_ENV !== 'development' : raw.VERCEL === '1';
  if (e.NODE_ENV !== 'production' && !deployed) return [];

  const problems: string[] = [];

  // Checked on its own, whatever PAYMENT_ENV says: a sandbox deployment with
  // mock payments on would let anyone mark an order paid.
  if (e.PAYMENTS_MOCK) {
    problems.push('PAYMENTS_MOCK=1 is for local development only. Remove it or set it to 0.');
  }
  if (PLACEHOLDER_SECRET.test(e.AUTH_SECRET) || e.AUTH_SECRET.length < 32) {
    problems.push('AUTH_SECRET must be a real random value of at least 32 characters (openssl rand -base64 32).');
  }

  const appHost = hostOf(e.NEXT_PUBLIC_APP_URL);
  const appIsLocal = appHost != null && isLocalHost(appHost);
  if (!appIsLocal && !e.NEXT_PUBLIC_APP_URL.startsWith('https://')) {
    problems.push('NEXT_PUBLIC_APP_URL must use https.');
  }

  if (deployed) {
    if (appIsLocal) problems.push('NEXT_PUBLIC_APP_URL still points at localhost.');
    const dbHost = hostOf(e.DATABASE_URL);
    if (dbHost && isLocalHost(dbHost)) problems.push('DATABASE_URL still points at a local database.');
  }

  if (e.PAYMENT_ENV === 'live') {
    if (appIsLocal) problems.push('PAYMENT_ENV=live cannot run against a localhost app URL.');
    if (/^MK_TEST_/i.test(e.MONNIFY_API_KEY)) {
      problems.push('PAYMENT_ENV=live but MONNIFY_API_KEY is a test key (MK_TEST_…).');
    }
  }
  if (e.PAYMENT_ENV === 'sandbox' && /^MK_PROD_/i.test(e.MONNIFY_API_KEY)) {
    problems.push('PAYMENT_ENV=sandbox but MONNIFY_API_KEY is a production key (MK_PROD_…).');
  }

  if (e.NOTIFICATIONS_EMAIL_DRIVER === 'resend' && !e.RESEND_API_KEY) {
    problems.push('NOTIFICATIONS_EMAIL_DRIVER=resend needs RESEND_API_KEY.');
  }
  if (e.NOTIFICATIONS_EMAIL_DRIVER === 'resend' && e.RESEND_FROM.includes('.example')) {
    problems.push('RESEND_FROM still uses the example domain.');
  }
  if (e.NOTIFICATIONS_SMS_DRIVER === 'termii' && !e.TERMII_API_KEY) {
    problems.push('NOTIFICATIONS_SMS_DRIVER=termii needs TERMII_API_KEY.');
  }
  if (e.STORAGE_DRIVER === 's3') {
    for (const key of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_PUBLIC_HOST'] as const) {
      if (!e[key]) problems.push(`STORAGE_DRIVER=s3 needs ${key}.`);
    }
  }
  if (e.CRON_SECRET && e.CRON_SECRET.length < 16) {
    problems.push('CRON_SECRET must be at least 16 characters.');
  }

  return problems;
}

/** Parse and check a raw environment. Throws with every problem listed. */
export function loadEnv(raw: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration. See .env.example.\n${lines.join('\n')}`);
  }
  const problems = productionProblems(parsed.data, raw);
  if (problems.length > 0) {
    throw new Error(
      `Refusing to start with an unsafe production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }
  return parsed.data;
}

export const env = loadEnv(process.env);

export const isProduction = env.NODE_ENV === 'production';
export const isLivePayments = env.PAYMENT_ENV === 'live';

/**
 * Second lock on mock payments, independent of the boot check above: even if
 * that check were removed, a production build can never reach the mock.
 */
export function mockAllowed(e: Pick<Env, 'NODE_ENV' | 'PAYMENTS_MOCK' | 'PAYMENT_ENV'>): boolean {
  return e.PAYMENTS_MOCK && e.NODE_ENV !== 'production' && e.PAYMENT_ENV !== 'live';
}
export const paymentsMockEnabled = mockAllowed(env);

/** Resolve the active base URL for a payment provider given PAYMENT_ENV. */
export function opayBaseUrl(): string {
  return isLivePayments ? env.OPAY_BASE_URL_LIVE : env.OPAY_BASE_URL_SANDBOX;
}
export function monnifyBaseUrl(): string {
  return isLivePayments ? env.MONNIFY_BASE_URL_LIVE : env.MONNIFY_BASE_URL_SANDBOX;
}
