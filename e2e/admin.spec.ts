import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { ADMIN, addSimple, db, expectNoOverflow, fillContact, fillDelivery, payAs, signIn, STAFF, watchConsole } from './helpers';

test.afterAll(() => db.$disconnect());
test.beforeEach(() => db.rateLimitBucket.deleteMany());

test('sign-in: wrong details, right details, and no way round it', async ({ page }) => {
  for (const path of ['/admin', '/admin/orders', '/admin/settings']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  }
  expect((await page.request.get('/admin/payments/export', { maxRedirects: 0 })).status()).toBe(307);
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill('not the password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Wrong email or password.')).toBeVisible();

  // Signing in never sends you to another website.
  await page.goto('/login?callbackUrl=https://evil.example/admin');
  await page.getByLabel('Email').fill(ADMIN.email.toUpperCase());
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/localhost:3100\/admin$/);
  await page.goto('/login?callbackUrl=//evil.example');
  await expect(page).toHaveURL(/localhost:3100\/admin$/);
});

test('admin data cannot be fetched signed out, even by asking for a page without its layout', async ({ request }) => {
  // Next.js lets a browser request one segment of a page. A sign-in check that
  // lives only in the layout is skipped that way, which used to expose every order.
  const secret = 'Leak Canary';
  const order = await db.order.create({
    data: {
      orderNumber: `FDV-20260101-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      accessToken: crypto.randomUUID() + crypto.randomUUID(),
      customerName: secret, guestEmail: 'canary@example.com', guestPhone: '08030000000',
      fulfillmentType: 'PICKUP', subtotalKobo: 100, totalKobo: 100, sectionSubtotals: {},
    },
  });
  try {
    for (const [path, segments] of [
      ['/admin/orders', ['orders']],
      [`/admin/orders/${order.orderNumber}`, ['orders', ['orderNumber', order.orderNumber, 'd']]],
      ['/admin/customers', ['customers']],
      ['/admin/payments', ['payments']],
    ] as const) {
      const leaf = [...segments].reverse().reduce<unknown>((inner, seg) => ({ children: [seg, inner, null, null] }), {
        children: ['__PAGE__', {}, null, 'refetch'],
      });
      const tree = ['', { children: ['admin', leaf, null, null] }, null, null, true];
      const res = await request.get(path, {
        maxRedirects: 0,
        headers: { RSC: '1', 'Next-Router-State-Tree': encodeURIComponent(JSON.stringify(tree)) },
      });
      expect(res.status(), path).toBe(307); // turned away by the middleware
      expect(await res.text()).not.toContain(secret);
    }
  } finally {
    await db.order.delete({ where: { id: order.id } });
  }
});

test('too many wrong passwords lock the account for a while', async ({ page }) => {
  await page.goto('/login');
  for (let i = 0; i < 9; i++) {
    await page.getByLabel('Email').fill('target@example.com');
    await page.getByLabel('Password').fill(`guess ${i}`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  }
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
});

test('create a product with a photo and options, sell it, change it', async ({ page }, info) => {
  const problems = watchConsole(page);
  // Its own name each try: a slow first attempt may have saved the product already.
  const name = `Test Smoothie ${info.project.name} ${info.repeatEachIndex}${info.retry}`;
  await signIn(page, ADMIN);
  await page.goto('/admin/catalog/cafe/new');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Category').selectOption({ label: 'Fruit Juice' });

  // A refused save keeps what was typed.
  await page.getByLabel('Price (₦)').fill('2750.50');
  await page.getByRole('button', { name: 'Add option group' }).click();
  await page.getByRole('button', { name: 'Create product' }).click();
  await expect(page.getByText('Name every option group')).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name);
  await expect(page.getByLabel('Category')).toHaveValue(/.+/);

  await page.getByLabel('Group name').fill('Size');
  await page.getByLabel('Choice name').fill('Large');
  await page.getByLabel('Extra cost of Large').fill('500');
  await page.locator('#photo').setInputFiles({
    name: 'phone photo.jpg',
    mimeType: 'image/jpeg',
    buffer: await sharp({ create: { width: 900, height: 900, channels: 3, background: '#8a3b2a' } }).jpeg().toBuffer(),
  });
  await expect(page.getByText('Replace photo')).toBeVisible();
  await page.getByRole('button', { name: 'Create product' }).click();
  // Saving a photo also makes the dev server compile the next page; 15 s was too short on CI.
  await expect(page.getByText('Product saved.')).toBeVisible({ timeout: 45_000 });

  const slug = name.toLowerCase().replaceAll(' ', '-');
  await page.goto(`/cafe/${slug}`);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('img', { name })).toBeVisible();
  await page.getByText('Large').click();
  await expect(page.getByRole('button', { name: 'Add to cart · ₦3,250.50' })).toBeVisible();

  await page.goto(`/admin/catalog/cafe/${slug}`);
  await page.getByLabel('On sale').uncheck();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Product saved.')).toBeVisible();
  expect((await page.goto(`/cafe/${slug}`))!.status()).toBe(404);
  expect(problems).toEqual([]);
});

test('a large phone photo is shrunk and accepted', async ({ page }) => {
  // Noise doesn't compress, so this is bigger than the 4 MB the server takes.
  const photo = await sharp({
    create: { width: 3000, height: 4000, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 60 } },
  }).jpeg({ quality: 90 }).toBuffer();
  expect(photo.byteLength).toBeGreaterThan(5 * 1024 * 1024);

  await signIn(page, STAFF);
  await page.goto('/admin/catalog/supermarket/new');
  const sent = page.waitForRequest('**/api/admin/uploads');
  await page.locator('#photo').setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: photo });
  const size = (await (await sent).allHeaders())['content-length'];
  expect(Number(size)).toBeLessThan(4 * 1024 * 1024);
  await expect(page.getByText('Replace photo')).toBeVisible();
});

test('WhatsApp order: attendant confirms, customer pays, staff finish it', async ({ page, browser }, info) => {
  const email = `wa-${info.project.name}@example.com`;
  const customer = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL });
  await customer.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: 'WhatsApp' }));
  const shop = await customer.newPage();
  await addSimple(shop, 'supermarket', 'Vegetable Oil');
  await addSimple(shop, 'cafe', 'Chicken Pie');
  await shop.goto('/checkout');
  await fillDelivery(shop);
  await fillContact(shop, email);
  await shop.getByRole('button', { name: 'Order on WhatsApp' }).click();
  await shop.waitForURL(/wa\.me/);
  const order = await db.order.findFirstOrThrow({ where: { guestEmail: email }, orderBy: { placedAt: 'desc' } });
  await shop.goto(`/order/${order.accessToken}`);

  await signIn(page, ADMIN);
  await page.goto('/admin/orders?status=PENDING_CONFIRMATION');
  await page.getByRole('link', { name: order.orderNumber }).click();
  await expectNoOverflow(page);
  await page.getByLabel('Quantity of Vegetable Oil').fill('2');
  await page.getByLabel('Quantity of Chicken Pie').fill('0');
  await page.getByLabel('Delivery fee (₦)').fill('2000');
  await page.getByRole('button', { name: 'Confirm order' }).click();
  // 2 × 7,200 + 2,000. No food left, so no packaging fee.
  await expect(page.getByText('Final amount ₦16,400.00')).toBeVisible();
  await expect(page.getByText(`/order/${order.accessToken}`)).toBeVisible();
  // Bank transfer recording is off unless the owner turns it on.
  await expect(page.getByText('Customer paid by bank transfer instead')).toHaveCount(0);

  await shop.reload();
  await expect(shop.getByRole('heading', { name: 'Confirmed and ready to pay' })).toBeVisible();
  await shop.getByRole('link', { name: 'Pay ₦16,400.00' }).click();
  await payAs(shop, /OPay/, 'Pay successfully');
  await expect(shop.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();

  await page.reload();
  for (const [button, status] of [
    ['Mark as preparing', 'Preparing'],
    ['Mark as packed', 'Packed'],
    ['Mark as out for delivery', 'Out for delivery'],
    ['Mark as completed', 'Completed'],
  ] as const) {
    await page.getByRole('button', { name: button }).click();
    await expect(page.locator('main').getByText(status, { exact: true }).first()).toBeVisible();
  }
  await shop.reload();
  await expect(shop.getByRole('heading', { name: 'Order complete' })).toBeVisible();
  await customer.close();
});

test('cancelling a paid order asks first, then shows a refund is due and records it', async ({ page }) => {
  await addSimple(page, 'supermarket', 'Bottled Water \\(crate\\)');
  await page.goto('/checkout');
  await fillDelivery(page);
  await fillContact(page, 'refund@example.com');
  await page.getByRole('button', { name: /^Pay ₦/ }).click();
  await payAs(page, /OPay/, 'Pay successfully');
  await expect(page.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  const order = await db.order.findFirstOrThrow({ where: { guestEmail: 'refund@example.com' }, orderBy: { placedAt: 'desc' } });
  const stock = () => db.product.findFirstOrThrow({ where: { slug: 'bottled-water-crate' } }).then((p) => p.stockOnHand);
  const sold = await stock();

  await signIn(page, ADMIN);
  await page.goto(`/admin/orders/${order.orderNumber}`);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('button', { name: 'No, keep it' }).click();
  expect((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('RECEIVED');
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('button', { name: 'Yes, go ahead' }).click();
  await expect(page.getByText('Cancelled after payment. Refund the customer.')).toBeVisible();
  expect(await stock()).toBe(sold + 1);

  await page.locator('summary', { hasText: 'Refund' }).click();
  await page.getByLabel('Refund reference').fill('OPAY-RF-1');
  await page.getByRole('button', { name: 'Record refund as sent' }).click();
  await page.getByRole('button', { name: 'Yes, go ahead' }).click();
  await expect(page.getByText(/refunded ₦4,100\.00 \(OPAY-RF-1\)/)).toBeVisible();
  await page.goto(`/order/${order.accessToken}`);
  await expect(page.getByText('Your refund has been sent.')).toBeVisible();
});

test('supermarket staff stay inside the supermarket', async ({ page }) => {
  const cafeOnly = await db.order.findFirst({ where: { items: { every: { section: 'CAFE' }, some: {} } } });
  await signIn(page, STAFF);
  await expect(page.getByText('Your sections: Supermarket')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Staff', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Settings', exact: true })).toHaveCount(0);

  for (const path of ['/admin/settings', '/admin/staff']) {
    await page.goto(path);
    await expect(page.getByText('Only administrators can open that page.')).toBeVisible();
  }
  for (const path of ['/admin/catalog/cafe', '/admin/catalog/restaurant/new', ...(cafeOnly ? [`/admin/orders/${cafeOnly.orderNumber}`] : [])]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
  }
  await page.goto('/admin/inventory');
  const row = page.getByRole('row', { name: /Spaghetti/ });
  await row.getByLabel('Units of Spaghetti').fill('5');
  await row.getByRole('button', { name: 'Save' }).click();
  await expect(row.getByText(/Spaghetti: \d+ on hand\./)).toBeVisible();
});

test('invite, join, change access, remove access', async ({ page, browser }, info) => {
  const email = `barista-${info.project.name}@example.com`;
  await signIn(page, ADMIN);
  await page.goto('/admin/staff');
  const invite = page.locator('section', { hasText: 'Invite someone' });
  await invite.getByLabel('Email').fill(email);
  await invite.getByRole('button', { name: 'Send invite' }).click();
  await expect(invite.getByText('Tick at least one section for staff.')).toBeVisible();
  await expect(invite.getByLabel('Email')).toHaveValue(email);
  await invite.getByLabel('Café').check();
  await invite.getByRole('button', { name: 'Send invite' }).click();
  const link = await invite.locator('code').innerText();

  const other = await browser.newContext({ ...info.project.use });
  const joiner = await other.newPage();
  await joiner.goto(link);
  await joiner.getByLabel('Your name').fill('Bola Barista');
  await joiner.getByLabel('Password').fill('password123');
  await joiner.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(joiner.getByText('too easy to guess')).toBeVisible();
  await joiner.getByLabel('Your name').fill('Bola Barista');
  await joiner.getByLabel('Password').fill('correct horse battery');
  await joiner.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(joiner.getByText('Your sections: Café')).toBeVisible();

  await page.reload();
  const card = page.getByRole('listitem').filter({ hasText: email });
  await card.getByRole('button', { name: 'Remove access' }).click();
  await card.getByRole('button', { name: 'Yes, go ahead' }).click();
  await expect(card).toHaveCount(0);
  // Signed out on their very next click, not when the session runs out.
  await joiner.goto('/admin/orders');
  await expect(joiner).toHaveURL(/\/login/);
  await other.close();
});

test('delivery by location: no fee at checkout, and staff must enter one to confirm', async ({ page, browser }, info) => {
  await db.settings.updateMany({ data: { deliveryFeeByLocation: true } });
  try {
    const email = `loc-${info.project.name}@example.com`;
    const customer = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL });
    let opened = '';
    await customer.route('https://wa.me/**', (r) => {
      opened = r.request().url();
      return r.fulfill({ contentType: 'text/html', body: 'WhatsApp' });
    });
    const shop = await customer.newPage();
    await addSimple(shop, 'cafe', 'Chicken Pie');
    await shop.goto('/checkout');
    await fillDelivery(shop);
    await fillContact(shop, email);
    await expect(shop.getByRole('button', { name: /^Pay/ })).toHaveCount(0);
    await expect(shop.getByText('Total before delivery').filter({ visible: true })).toBeVisible();
    await expectNoOverflow(shop);
    await shop.getByRole('button', { name: 'Order on WhatsApp' }).click();
    await shop.waitForURL(/wa\.me/);
    expect(new URL(opened).searchParams.get('text')).toContain('Estimated total: ₦1,400, plus delivery');
    const order = await db.order.findFirstOrThrow({ where: { guestEmail: email }, orderBy: { placedAt: 'desc' } });
    await shop.goto(`/order/${order.accessToken}`);
    await expect(shop.getByText('To be confirmed')).toBeVisible();

    await signIn(page, ADMIN);
    await page.goto(`/admin/orders/${order.orderNumber}`);
    const fee = page.getByLabel('Delivery fee (₦)');
    await expect(fee).toHaveValue('');
    // Past the browser's own check, the server refuses a forgotten fee too.
    await fee.evaluate((el: HTMLInputElement) => el.removeAttribute('required'));
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(page.getByText('Enter the delivery fee for this address.')).toBeVisible();
    await fee.fill('3100');
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(page.getByText('Final amount ₦4,500.00')).toBeVisible();
    await shop.reload();
    await expect(shop.getByRole('link', { name: 'Pay ₦4,500.00' })).toBeVisible();

    await shop.goto('/delivery');
    await expect(shop.getByText('The delivery fee depends on where you are.')).toBeVisible();
    await customer.close();
  } finally {
    await db.settings.updateMany({ data: { deliveryFeeByLocation: false } });
  }
});

test('bank transfer: admin sets the account, customer sees it, admin records the money', async ({ page, browser }, info) => {
  try {
    await signIn(page, ADMIN);
    await page.goto('/admin/settings');
    const save = page.getByRole('button', { name: 'Save settings' });
    await page.getByLabel('Let administrators mark a WhatsApp order as paid by bank transfer').check();
    await page.getByLabel('Bank', { exact: true }).fill('Example Bank');
    await page.getByLabel('Account name').fill('Fadiva Test Account');
    await page.getByLabel('Account number').fill('12345');
    await save.click();
    await expect(page.getByText('The account number must be 10 digits')).toBeVisible();
    await page.getByLabel('Account number').fill('0123 456 789');
    await save.click();
    await expect(page.getByText('Settings saved.')).toBeVisible();
    await expectNoOverflow(page);

    const email = `bank-${info.project.name}@example.com`;
    const customer = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL });
    await customer.route('https://wa.me/**', (r) => r.fulfill({ contentType: 'text/html', body: 'WhatsApp' }));
    const shop = await customer.newPage();
    await addSimple(shop, 'cafe', 'Chicken Pie');
    await shop.goto('/checkout');
    await fillDelivery(shop);
    await fillContact(shop, email);
    await shop.getByRole('button', { name: 'Order on WhatsApp' }).click();
    await shop.waitForURL(/wa\.me/);
    const order = await db.order.findFirstOrThrow({ where: { guestEmail: email }, orderBy: { placedAt: 'desc' } });

    // Not before an attendant has confirmed the order.
    await shop.goto(`/checkout/payment/${order.accessToken}`);
    await expect(shop.getByText('0123456789')).toHaveCount(0);

    await page.goto(`/admin/orders/${order.orderNumber}`);
    await page.getByLabel('Delivery fee (₦)').fill('1000');
    await page.getByRole('button', { name: 'Confirm order' }).click();
    await expect(page.getByText('Final amount ₦2,400.00')).toBeVisible();

    await shop.goto(`/checkout/payment/${order.accessToken}`);
    await expect(shop.getByText('0123456789')).toBeVisible();
    await expect(shop.getByText('Fadiva Test Account')).toBeVisible();
    await expect(shop.getByText(order.orderNumber, { exact: true })).toBeVisible();
    await expectNoOverflow(shop);
    if (process.env.SHOT) await shop.screenshot({ path: process.env.SHOT, fullPage: true });

    await page.getByText('Customer paid by bank transfer instead').click();
    await page.getByLabel('Amount received (₦)').fill('2400');
    await page.getByLabel('Bank transfer reference').fill(`TRF-${info.project.name}-${order.orderNumber}`);
    await page.getByLabel(/I have seen this money/).check();
    await page.getByRole('button', { name: 'Record transfer' }).click();
    await page.getByRole('button', { name: 'Yes, go ahead' }).click();
    await expect.poll(async () => (await db.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('RECEIVED');
    await shop.goto(`/order/${order.accessToken}`);
    await expect(shop.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
    await customer.close();
  } finally {
    await db.settings.updateMany({
      data: { manualPaymentsEnabled: false, bankName: '', bankAccountName: '', bankAccountNumber: '' },
    });
  }
});

test('settings, categories, pickup hours, reports and downloads', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/admin/settings');
  await page.getByLabel('Phone number').first().fill('0803 555 0101');
  await page.getByLabel('Delivery fee (₦)').fill('1750');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();
  await expect(page.getByLabel('Delivery fee (₦)')).toHaveValue('1750');
  await page.goto('/delivery');
  await expect(page.getByText('flat ₦1,750 per order')).toBeVisible();
  await page.goto('/admin/settings');
  await page.getByLabel('Delivery fee (₦)').fill('1500');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved.')).toBeVisible();

  const store = page.locator('details', { hasText: 'Fadiva Store' });
  await store.locator('summary').click();
  await store.getByLabel('Sunday opens').fill('19:00');
  await store.getByRole('button', { name: 'Save location' }).click();
  await expect(page.getByText(/opening time that is earlier/)).toBeVisible();
  await expect(store.getByLabel('Sunday opens')).toHaveValue('19:00');
  await store.getByLabel('Sunday opens').fill('11:00');
  await store.getByRole('button', { name: 'Save location' }).click();
  await expect(page.getByText('Location saved.')).toBeVisible();

  await page.goto('/admin/reports');
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  await expectNoOverflow(page);
  for (const [path, link, header] of [
    ['/admin/reports', 'Export products', 'section,product,units,item_sales_ngn'],
    ['/admin/payments', 'Export CSV', 'created_at_lagos,order_number'],
    ['/admin/orders', 'Export CSV', 'order_number,placed_at_lagos'],
  ] as const) {
    await page.goto(path);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: link }).click()]);
    const chunks: Buffer[] = [];
    for await (const c of await download.createReadStream()) chunks.push(c as Buffer);
    expect(Buffer.concat(chunks).toString('utf8')).toContain(header);
  }
});
