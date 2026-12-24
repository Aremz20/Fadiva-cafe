import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ADMIN, db, expectNoOverflow, signIn, watchConsole } from './helpers';

test.afterAll(() => db.$disconnect());
test.beforeEach(() => db.rateLimitBucket.deleteMany());

const PUBLIC = [
  '/', '/supermarket', '/delight', '/cafe', '/bakery', '/restaurant', '/restaurant/yam-with-sauce', '/supermarket?q=nothing-like-this', '/cart', '/checkout',
  '/track', '/contact', '/delivery', '/refunds', '/privacy', '/terms', '/login', '/join?token=nope', '/no-such-page',
];
const STAFF_PAGES = [
  '/admin', '/admin/orders', '/admin/catalog', '/admin/catalog/restaurant', '/admin/catalog/restaurant/yam-with-sauce',
  '/admin/catalog/cafe/categories', '/admin/catalog/bulk-prices', '/admin/inventory', '/admin/customers', '/admin/payments',
  '/admin/reports', '/admin/staff', '/admin/settings', '/admin/account',
];

async function check(page: import('@playwright/test').Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expectNoOverflow(page);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.map((v) => `${path}: ${v.id} (${v.nodes.length}) ${v.nodes[0]!.target.join(' ')} ${v.nodes[0]!.failureSummary?.split('\n')[1]?.trim() ?? ''}`);
}

test('public pages: load cleanly, fit the screen, pass accessibility checks', async ({ page }) => {
  test.slow();
  const problems = watchConsole(page);
  const found: string[] = [];
  for (const path of PUBLIC) found.push(...(await check(page, path)));
  expect(found).toEqual([]);
  expect(problems).toEqual([]);
});

test('dashboard pages: load cleanly, fit the screen, pass accessibility checks', async ({ page }) => {
  test.slow();
  const problems = watchConsole(page);
  await signIn(page, ADMIN);
  const found: string[] = [];
  for (const path of STAFF_PAGES) found.push(...(await check(page, path)));
  expect(found).toEqual([]);
  expect(problems).toEqual([]);
});

test('every page carries the security headers', async ({ request }) => {
  for (const path of ['/', '/delight', '/checkout', '/login']) {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy'], path).toMatch(/script-src 'self' 'nonce-[^']+'/);
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
  }
});

test('missing pages answer "not found", not "OK"', async ({ request }) => {
  for (const path of ['/no-such-page', '/cafe/no-such-product', '/bakery/chicken-pie', '/order/not-a-token']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

test('menus open, close with Escape and work from the keyboard', async ({ page }, info) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  if (info.project.name !== 'phone') return;
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Open menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu.getByRole('link', { name: /Restaurant/ })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
});
