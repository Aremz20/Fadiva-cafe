import { defineConfig, devices } from '@playwright/test';

/**
 * Whole journeys in a real browser, on a phone and on a desktop, against the
 * dev server with simulated payments and a disposable database.
 *
 *   npm run test:e2e
 *
 * Needs Postgres and a database whose name ends in _test (E2E_DATABASE_URL).
 * It is emptied and re-seeded at the start. Don't run it while `npm run dev`
 * or a build is running: they share the .next folder.
 */
const PORT = 3100;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://fadiva:fadiva@localhost:5432/fadiva_e2e_test?schema=public';

const env = {
  NODE_ENV: 'development',
  NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
  DATABASE_URL: E2E_DATABASE_URL,
  DIRECT_DATABASE_URL: E2E_DATABASE_URL,
  AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e',
  PAYMENT_ENV: 'sandbox',
  PAYMENTS_MOCK: '1',
  // Not a real number: 000 0000 is never assigned.
  WHATSAPP_ORDER_NUMBER: '2348000000000',
  NOTIFICATIONS_EMAIL_DRIVER: 'console',
  NOTIFICATIONS_SMS_DRIVER: 'console',
  STORAGE_DRIVER: 'local',
  SEED_ADMIN_PASSWORD: 'E2e-admin-password-1',
  SEED_STAFF_PASSWORD: 'E2e-staff-password-1',
};
Object.assign(process.env, { ...env, NODE_ENV: process.env.NODE_ENV });

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1, // one shop, one stock room
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: env.NEXT_PUBLIC_APP_URL,
    channel: process.env.PW_CHANNEL, // e.g. "chrome" to use the installed browser
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `${env.NEXT_PUBLIC_APP_URL}/api/health`,
    env,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
