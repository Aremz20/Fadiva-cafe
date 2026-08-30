import { z } from 'zod';

/**
 * Central, validated environment access. Import `env` from here instead of
 * reading `process.env` directly so a missing/blank var fails fast at boot
 * with a clear message rather than deep inside a request.
 *
 * Only server code should import this module.
 */

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  NEXT_PUBLIC_APP_URL: z.string().url(),

  DATABASE_URL: z.string().min(1),
  DIRECT_DATABASE_URL: z.string().min(1).optional(),

  AUTH_SECRET: z.string().min(16),
  AUTH_GOOGLE_ID: z.string().optional().default(''),
  AUTH_GOOGLE_SECRET: z.string().optional().default(''),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_ENDPOINT: z.string().optional().default(''),
  S3_REGION: z.string().optional().default(''),
  S3_BUCKET: z.string().optional().default(''),
  S3_ACCESS_KEY_ID: z.string().optional().default(''),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
  S3_PUBLIC_HOST: z.string().optional().default(''),

  NOTIFICATIONS_EMAIL_DRIVER: z.enum(['console', 'resend']).default('console'),
  NOTIFICATIONS_SMS_DRIVER: z.enum(['console', 'termii']).default('console'),
  RESEND_API_KEY: z.string().optional().default(''),
  RESEND_FROM: z.string().optional().default('Fadiva <orders@fadiva.example>'),
  TERMII_API_KEY: z.string().optional().default(''),
  TERMII_SENDER_ID: z.string().optional().default('Fadiva'),

  PAYMENT_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  // Local-only: replace the real provider HTTP with a simulated hosted checkout
  // so the full initiate → webhook → verify → order pipeline can be exercised
  // without OPay/Monnify sandbox credentials. MUST be unset in production.
  PAYMENTS_MOCK: z
    .enum(['0', '1'])
    .default('0')
    .transform((v) => v === '1'),

  OPAY_BASE_URL_SANDBOX: z.string().url().default('https://sandboxapi.opaycheckout.com'),
  OPAY_BASE_URL_LIVE: z.string().url().default('https://liveapi.opaycheckout.com'),
  OPAY_MERCHANT_ID: z.string().optional().default(''),
  OPAY_PUBLIC_KEY: z.string().optional().default(''),
  OPAY_PRIVATE_KEY: z.string().optional().default(''),
  OPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  MONNIFY_BASE_URL_SANDBOX: z.string().url().default('https://sandbox.monnify.com'),
  MONNIFY_BASE_URL_LIVE: z.string().url().default('https://api.monnify.com'),
  MONNIFY_API_KEY: z.string().optional().default(''),
  MONNIFY_SECRET_KEY: z.string().optional().default(''),
  MONNIFY_CONTRACT_CODE: z.string().optional().default(''),
  MONNIFY_WEBHOOK_SECRET: z.string().optional().default(''),

  RATELIMIT_REDIS_URL: z.string().optional().default(''),
  RATELIMIT_REDIS_TOKEN: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration. See .env.example.');
}

export const env = parsed.data;

export const isLivePayments = env.PAYMENT_ENV === 'live';
export const paymentsMockEnabled = env.PAYMENTS_MOCK && !isLivePayments;

/** Resolve the active base URL for a payment provider given PAYMENT_ENV. */
export function opayBaseUrl(): string {
  return isLivePayments ? env.OPAY_BASE_URL_LIVE : env.OPAY_BASE_URL_SANDBOX;
}
export function monnifyBaseUrl(): string {
  return isLivePayments ? env.MONNIFY_BASE_URL_LIVE : env.MONNIFY_BASE_URL_SANDBOX;
}
