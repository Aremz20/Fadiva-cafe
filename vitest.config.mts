import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const resolve = {
  alias: {
    '@': fileURLToPath(new URL('./src', import.meta.url)),
    // `server-only` throws when imported outside an RSC bundler; neutralise it.
    'server-only': fileURLToPath(new URL('./tests/stubs/empty.ts', import.meta.url)),
  },
};

/**
 *  unit         pure logic and HTTP clients with fetch stubbed. No database.
 *  integration  services and server actions against a real, disposable Postgres
 *               (TEST_DATABASE_URL; the database name must end in _test).
 */
export default defineConfig({
  test: {
    coverage: { provider: 'v8', include: ['src/lib/**', 'src/server/**'] },
    projects: [
      {
        resolve,
        test: { name: 'unit', environment: 'node', include: ['tests/unit/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
      },
      {
        resolve,
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
          globalSetup: ['tests/integration/global-setup.ts'],
          setupFiles: ['tests/integration/setup.ts'],
          fileParallelism: false, // the files share one database
          testTimeout: 20_000,
        },
      },
    ],
  },
});
