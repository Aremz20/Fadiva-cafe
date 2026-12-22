import { expect, test } from '@playwright/test';
import { addSimple, db, expectNoOverflow, fillContact, fillDelivery, payAs, watchConsole } from './helpers';

test.afterAll(() => db.$disconnect());
// Other tests in the run also count against the shared limits.
test.beforeEach(() => db.rateLimitBucket.deleteMany());

test('one cart from all three sections, a failed payment, then a successful one', async ({ page }) => {
  const problems = watchConsole(page);

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await addSimple(page, 'supermarket', 'Spaghetti');
  await addSimple(page, 'cafe', 'Chicken Pie');

  // A restaurant dish with a paid option.
  await page.goto('/restaurant');
  await page.getByRole('link', { name: /Choose options for Yam with Sauce/ }).click();
  await page.getByText('Fish Sauce').click();
  await expect(page.getByRole('button', { name: /Add to cart · ₦6,500\.00/ })).toBeVisible();
  await page.getByRole('button', { name: /Add to cart/ }).click();
  await page.getByRole('link', { name: 'Go to cart' }).click();

  // Quantities, removal, and a reload.
  await expect(page.getByRole('heading', { name: 'Supermarket' })).toBeVisible();
  await page.getByRole('button', { name: 'More Spaghetti' }).click();
  await expect(page.getByText('₦1,900.00').first()).toBeVisible();
  await page.getByRole('button', { name: 'Remove Chicken Pie' }).click();
  await expect(page.getByText('Chicken Pie')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('₦1,900.00').first()).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole('link', { name: 'Checkout' }).click();

  // 1,900 + 6,500 + 200 packaging + 1,500 delivery
  await fillDelivery(page);
  await fillContact(page);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Pay ₦10,100.00 online' }).click();

  await expect(page.getByRole('heading', { name: 'Pay for your order' })).toBeVisible();
  // Change of mind on the provider's page: Back must leave the buttons usable.
  await page.getByRole('button', { name: /OPay/ }).click();
  await page.waitForURL(/\/checkout\/mock\//);
  await page.goBack();
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button', { name: /OPay/ })).toBeEnabled();
  await payAs(page, /OPay/, 'Simulate failed payment');
  await expect(page.getByRole('heading', { name: 'Payment not completed' })).toBeVisible();

  await page.getByRole('link', { name: /^Pay ₦/ }).click();
  await payAs(page, /Moniepoint/, 'Pay successfully');
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expectNoOverflow(page);

  const orderNumber = await page.getByText(/^FDV-\d{8}-/).first().innerText();
  const order = await db.order.findUniqueOrThrow({ where: { orderNumber }, include: { transactions: true } });
  expect(order).toMatchObject({ status: 'RECEIVED', totalKobo: 1_010_000, paymentMethod: 'MONNIFY' });
  expect(order.transactions.map((t) => t.status).sort()).toEqual(['FAILED', 'PAID']);

  // The cart is empty again and the order can be repeated.
  await page.getByRole('button', { name: 'Order these again' }).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.getByText('Fish Sauce')).toBeVisible();
  expect(problems).toEqual([]);
});

test('WhatsApp checkout sends the order without personal details, and nothing is marked paid', async ({ page, context }) => {
  // Stand in for WhatsApp so the test never leaves this machine.
  let opened = '';
  await context.route('https://wa.me/**', (route) => {
    opened = route.request().url();
    return route.fulfill({ contentType: 'text/html', body: '<h1>WhatsApp</h1>' });
  });

  await addSimple(page, 'cafe', 'Samosa \\(2 pcs\\)');
  await page.goto('/checkout');
  await fillDelivery(page);
  await fillContact(page, 'wa@example.com');
  await page.getByRole('button', { name: 'Order on WhatsApp' }).click();

  await page.waitForURL(/wa\.me/);
  const message = new URL(opened).searchParams.get('text')!;
  expect(new URL(opened).pathname).toBe('/2348000000000');
  expect(message).toMatch(/FDV-\d{8}-\w{5}/);
  expect(message).toContain('1 × Samosa (2 pcs)');
  expect(message).toContain('Estimated total: ₦2,700');
  expect(opened).not.toMatch(/Ada|0803|wa%40|example\.com|Example%20Road|order%2F/i);

  // Coming back shows the order still waiting, and it doesn't bounce to WhatsApp again.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Send your order on WhatsApp' })).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.getByRole('link', { name: 'Send order on WhatsApp' })).toBeVisible();
  await expectNoOverflow(page);
  const order = await db.order.findFirstOrThrow({ where: { guestEmail: 'wa@example.com' }, orderBy: { placedAt: 'desc' } });
  expect(order).toMatchObject({ status: 'PENDING_CONFIRMATION', channel: 'WHATSAPP', paidAt: null });
  await expect(page.getByRole('link', { name: /^Pay/ })).toHaveCount(0);
});

test('orders can be found with number and email, and by nobody else', async ({ page }) => {
  await addSimple(page, 'cafe', 'Chicken Pie');
  await page.goto('/checkout');
  await fillDelivery(page);
  await fillContact(page, 'private@example.com');
  await page.getByRole('button', { name: /^Pay ₦/ }).click();
  await expect(page.getByRole('heading', { name: 'Pay for your order' })).toBeVisible();
  const order = await db.order.findFirstOrThrow({ where: { guestEmail: 'private@example.com' }, orderBy: { placedAt: 'desc' } });

  for (const path of [`/order/${order.orderNumber}`, `/order/${order.id}`, `/checkout/payment/${order.orderNumber}`]) {
    const res = await page.goto(path);
    expect(res!.status(), path).toBe(404);
    await expect(page.getByText('private@example.com')).toHaveCount(0);
  }

  await page.goto('/track');
  for (const guess of ['someone@example.com', 'x%@example.com']) {
    await page.getByLabel('Order number').fill(order.orderNumber);
    await page.getByLabel('Email used at checkout').fill(guess);
    await page.getByRole('button', { name: 'Find my order' }).click();
    await expect(page.getByText("We couldn't find an order")).toBeVisible();
  }
  await page.getByLabel('Order number').fill(order.orderNumber.toLowerCase());
  await page.getByLabel('Email used at checkout').fill('Private@Example.com');
  await page.getByRole('button', { name: 'Find my order' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for payment' })).toBeVisible();
  expect(page.url()).not.toMatch(/private|example/i);
});

test('a cart left overnight is brought up to date before paying', async ({ page }) => {
  await addSimple(page, 'cafe', 'Watermelon Juice');
  const juice = await db.product.findFirstOrThrow({ where: { slug: 'watermelon-juice' } });
  try {
    await db.product.update({ where: { id: juice.id }, data: { priceKobo: 230_000 } });
    await page.goto('/cart');
    await expect(page.getByText('Watermelon Juice is now ₦2,300.00 each (was ₦2,000.00).')).toBeVisible();

    // And if it changes again while they fill in the form, they are asked first.
    await page.goto('/checkout');
    await fillDelivery(page);
    await fillContact(page);
    await db.product.update({ where: { id: juice.id }, data: { priceKobo: 250_000 } });
    await page.getByRole('button', { name: /^Pay ₦4,000\.00/ }).click();
    await expect(page.getByText('Some prices changed since you filled your cart')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay ₦4,200.00 online' })).toBeVisible();
    await db.product.update({ where: { id: juice.id }, data: { isAvailable: false } });
    await page.goto('/cart');
    await expect(page.getByText(/currently unavailable. We took it out of your cart/)).toBeVisible();
  } finally {
    await db.product.update({ where: { id: juice.id }, data: { priceKobo: 200_000, isAvailable: true } });
  }
});

test('checkout explains what is missing and puts the cursor there', async ({ page }) => {
  await addSimple(page, 'supermarket', 'Tomatoes');
  await page.goto('/checkout');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter the street address')).toBeVisible();
  await expect(page.getByLabel('Street address')).toBeFocused();

  await page.getByRole('button', { name: /^Pickup/ }).click();
  await expect(page.getByLabel('Pickup time')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Full name').fill('Ada Obi');
  await page.getByLabel('Phone number').fill('12');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByRole('button', { name: /^Pay ₦/ }).click();
  await expect(page.getByText('Enter a valid phone number')).toBeVisible();
  await expect(page.getByLabel('Phone number')).toBeFocused();
});

test('the mock payment page only works for a real reference, and return links prove nothing', async ({ page }) => {
  expect((await page.goto('/checkout/mock/opay/NOT-A-REFERENCE'))!.status()).toBe(404);
  await page.goto('/checkout/return?ref=NOT-A-REFERENCE');
  await expect(page).toHaveURL(/\/track$/);
});
