import { expect, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

export const db = new PrismaClient();
export const ADMIN = { email: 'admin@fadiva.example', password: process.env.SEED_ADMIN_PASSWORD! };
export const STAFF = { email: 'stock@fadiva.example', password: process.env.SEED_STAFF_PASSWORD! };

/** Fail the test on anything the browser complains about: script errors, CSP blocks, hydration. */
export function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (/Failed to load resource/.test(text)) return; // expected 404s are asserted directly
    problems.push(text.slice(0, 400));
  });
  return problems;
}

export async function addSimple(page: Page, section: string, name: string) {
  await page.goto(`/${section}`);
  const button = page.getByRole('button', { name: new RegExp(`^Add ${name}$`) });
  await button.click();
  await expect(page.getByText('Added', { exact: true })).toBeVisible();
}

export async function fillDelivery(page: Page) {
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^Delivery/ }).click();
  await page.getByLabel('Street address').fill('5 Example Road');
  await page.getByLabel('City').fill('Lagos');
  await page.getByRole('button', { name: 'Continue' }).click();
}
export async function fillContact(page: Page, email = 'ada@example.com') {
  await page.getByLabel('Full name').fill('Ada Obi');
  await page.getByLabel('Phone number').fill('0803 123 4567');
  await page.getByLabel('Email').fill(email);
}

export async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Password').fill(who.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin/);
}

/** On the simulated provider page. It is a full page load, so let its scripts arrive first. */
export async function payAs(page: Page, provider: RegExp, outcome: string) {
  await page.getByRole('button', { name: provider }).click();
  await page.waitForURL(/\/checkout\/mock\//);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: outcome }).click();
  await page.waitForURL(/\/order\//);
}

/** No sideways scrolling: the classic sign of a broken phone layout. */
export async function expectNoOverflow(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `page is ${extra}px wider than the screen at ${page.url()}`).toBeLessThanOrEqual(0);
}
