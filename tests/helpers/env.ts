/**
 * Deterministic env for tests. Applied before anything imports src/env.ts, and
 * it overrides the shell, so a developer's own keys are never used by a test.
 */
export const TEST_ENV: Record<string, string> = {
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://test:test@localhost:5432/unit_tests_have_no_database?schema=public',
  AUTH_SECRET: 'test-secret-test-secret-test-secret',
  PAYMENT_ENV: 'sandbox',
  PAYMENTS_MOCK: '0',
  OPAY_MERCHANT_ID: 'TEST_MERCHANT',
  OPAY_PUBLIC_KEY: 'OPAYPUB-TEST',
  OPAY_PRIVATE_KEY: 'OPAYPRV-TEST-KEY',
  MONNIFY_API_KEY: 'MK_TEST_ABC',
  MONNIFY_SECRET_KEY: 'monnify-secret-key',
  MONNIFY_CONTRACT_CODE: '1234567890',
  NOTIFICATIONS_EMAIL_DRIVER: 'console',
  NOTIFICATIONS_SMS_DRIVER: 'console',
  STORAGE_DRIVER: 'local',
  WHATSAPP_ORDER_NUMBER: '2348000000000',
  CRON_SECRET: 'cron-secret-for-tests-only',
};

export function applyTestEnv(overrides: Record<string, string> = {}): void {
  Object.assign(process.env, TEST_ENV, overrides);
}

export function testDatabaseUrl(): string {
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgresql://fadiva:fadiva@localhost:5432/fadiva_test?schema=public';
  // These tests empty every table. Refuse anything that isn't clearly for that.
  if (!/_test$/.test(new URL(url).pathname)) {
    throw new Error(`TEST_DATABASE_URL must point at a database whose name ends in _test (got ${new URL(url).pathname}).`);
  }
  return url;
}
