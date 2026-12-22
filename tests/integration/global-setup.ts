import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from '../helpers/env';

/** Bring the test database up to date with the real migrations, as production will be. */
export default function setup() {
  const url = testDatabaseUrl();
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url, DIRECT_DATABASE_URL: url },
    stdio: 'pipe',
  });
}
