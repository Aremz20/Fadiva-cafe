import { beforeEach, vi } from 'vitest';
import { applyTestEnv, testDatabaseUrl } from '../helpers/env';

applyTestEnv({ DATABASE_URL: testDatabaseUrl(), DIRECT_DATABASE_URL: testDatabaseUrl(), PAYMENTS_MOCK: '1' });

// Pieces of Next.js that only exist inside a request.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }) }));
vi.mock('next/server', async (original) => ({ ...(await original<object>()), after: vi.fn() }));
vi.mock('@/auth', () => ({
  auth: async () => (globalThis as { __user?: unknown }).__user ? { user: (globalThis as { __user?: unknown }).__user } : null,
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  (globalThis as { __user?: unknown }).__user = undefined;
  const { resetDatabase } = await import('./fixtures');
  await resetDatabase();
});
