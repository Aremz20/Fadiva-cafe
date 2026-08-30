/**
 * Deterministic env for tests. Imported first by tests/setup.ts so that
 * `src/env.ts` validates against these values rather than the developer's .env.
 */
export function applyTestEnv(): void {
  const defaults: Record<string, string> = {
    NODE_ENV: 'test',
    NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://test:test@localhost:5432/test?schema=public',
    DIRECT_DATABASE_URL: 'postgresql://test:test@localhost:5432/test?schema=public',
    AUTH_SECRET: 'test-secret-test-secret-test-secret',
    PAYMENT_ENV: 'sandbox',
    OPAY_MERCHANT_ID: 'TEST_MERCHANT',
    OPAY_PUBLIC_KEY: 'OPAYPUB-TEST',
    OPAY_PRIVATE_KEY: 'OPAYPRV-TEST-KEY',
    OPAY_WEBHOOK_SECRET: 'opay-webhook-secret',
    MONNIFY_API_KEY: 'MK_TEST_ABC',
    MONNIFY_SECRET_KEY: 'monnify-secret-key',
    MONNIFY_CONTRACT_CODE: '1234567890',
  };
  for (const [key, value] of Object.entries(defaults)) {
    if (!process.env[key]) process.env[key] = value;
  }
}
