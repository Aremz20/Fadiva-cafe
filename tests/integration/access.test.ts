import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';
import { getCustomer, listCustomers } from '@/server/admin/customers';
import { getDashboardData } from '@/server/admin/dashboard';
import { getOrderDetail, listOrders } from '@/server/admin/orders';
import { listTransactions, transactionSummary } from '@/server/admin/payments';
import { reportPeriod, salesByCategory, salesByProduct, salesOverTime } from '@/server/admin/reports';
import { form, line, orderRow, paidOrder, placeWhatsapp, prisma, product, signInAs, stockOf, user, withOption } from './fixtures';

/** One supermarket-only, one café-only and one mixed order, all paid. */
async function shop() {
  const [rice, cake] = [
    await product('SUPERMARKET', { priceKobo: 500_000, stock: 50, name: 'Rice' }),
    await product('CAFE', { priceKobo: 100_000, name: 'Cake' }),
  ];
  const people = {
    admin: await user('ADMIN'),
    grocer: await user('STAFF', ['SUPERMARKET']),
    barista: await user('STAFF', ['CAFE']),
    both: await user('STAFF', ['SUPERMARKET', 'CAFE']),
    nobody: await user('STAFF', []),
  };
  const orders = {
    grocery: await paidOrder([line(rice)], { email: 'grocery@example.com' }),
    cafe: await paidOrder([line(cake)], { email: 'cafe@example.com' }),
    mixed: await paidOrder([line(rice), line(cake, 2)], { email: 'mixed@example.com' }),
  };
  return { rice, cake, ...people, ...orders };
}
type Shop = Awaited<ReturnType<typeof shop>>;

describe('what staff can see', () => {
  let s: Shop;
  beforeEach(async () => {
    s = await shop();
  });

  it('orders: only those with something from their sections, and only their share of the money', async () => {
    const list = async (u: Shop['admin']) =>
      Object.fromEntries((await listOrders(u, {})).rows.map((o) => [o.orderNumber, o.amountKobo]));
    expect(await list(s.grocer)).toEqual({ [s.grocery.orderNumber]: s.grocery.totalKobo, [s.mixed.orderNumber]: 500_000 });
    expect(await list(s.barista)).toEqual({ [s.cafe.orderNumber]: s.cafe.totalKobo, [s.mixed.orderNumber]: 200_000 });
    expect(Object.keys(await list(s.admin))).toHaveLength(3);
    expect(await list(s.nobody)).toEqual({});
  });

  it('an order: hidden if none of it is theirs; a mixed one shows only their lines and no payments', async () => {
    expect(await getOrderDetail(s.grocer, s.cafe.orderNumber)).toBeNull();
    const mixed = (await getOrderDetail(s.grocer, s.mixed.orderNumber))!;
    expect(mixed).toMatchObject({ canAct: false, transactions: [], hiddenSections: ['CAFE'] });
    expect(mixed.items.map((i) => i.nameSnapshot)).toEqual(['Rice']);
    expect((await getOrderDetail(s.both, s.mixed.orderNumber))!).toMatchObject({ canAct: true });
  });

  it('payments: only for orders made up entirely of their sections', async () => {
    const numbers = async (u: Shop['admin']) => (await listTransactions(u, {})).map((t) => t.order.orderNumber).sort();
    expect(await numbers(s.grocer)).toEqual([s.grocery.orderNumber]);
    expect(await numbers(s.both)).toHaveLength(3);
    expect(await numbers(s.nobody)).toEqual([]);
    // Asking for another section in the filter must not widen anything.
    expect(await listTransactions(s.grocer, { section: 'CAFE' })).toEqual([]);
    expect((await transactionSummary(s.grocer, {})).receivedKobo).toBe(s.grocery.totalKobo);
  });

  it('customers: only those who bought from them, with only that spend', async () => {
    const list = async (u: Shop['admin']) =>
      Object.fromEntries((await listCustomers(u)).rows.map((c) => [c.email, c.spendKobo]));
    expect(await list(s.grocer)).toEqual({ 'grocery@example.com': 500_000, 'mixed@example.com': 500_000 });
    expect(await list(s.admin)).toMatchObject({ 'mixed@example.com': s.mixed.totalKobo });
    expect(await list(s.nobody)).toEqual({});
    expect(await getCustomer(s.grocer, 'cafe@example.com')).toBeNull();
    expect(await getCustomer(s.grocer, '%')).toBeNull();
    expect((await getCustomer(s.barista, 'MIXED@example.com'))!.orders[0]!.amountKobo).toBe(200_000);
  });

  it('customer search treats % and _ as ordinary characters', async () => {
    expect((await listCustomers(s.admin, '%')).total).toBe(0);
    expect((await listCustomers(s.admin, 'cafe@')).total).toBe(1);
  });

  it('dashboard and reports: only their own sales', async () => {
    const period = reportPeriod();
    const total = async (u: Shop['admin']) => (await salesOverTime(u, period)).reduce((n, d) => n + d.kobo, 0);
    expect(await total(s.grocer)).toBe(1_000_000);
    expect(await total(s.barista)).toBe(300_000);
    expect(await total(s.nobody)).toBe(0);
    expect(await total(s.admin)).toBe(s.grocery.totalKobo + s.cafe.totalKobo + s.mixed.totalKobo);
    expect((await salesByProduct(s.barista, period)).map((r) => r.name)).toEqual(['Cake']);
    expect((await salesByCategory(s.grocer, period)).map((r) => r.section)).toEqual(['SUPERMARKET']);
    const d = await getDashboardData(s.grocer);
    expect(d.revenue.today.totalKobo).toBe(1_000_000);
    expect(d.sectionRevenue.map((r) => r.section)).toEqual(['SUPERMARKET']);
  });

  it('CSV downloads follow the same rules as the pages, and need a sign-in', async () => {
    const files = {
      payments: (await import('@/app/admin/payments/export/route')).GET,
      orders: (await import('@/app/admin/orders/export/route')).GET,
      reports: (await import('@/app/admin/reports/export/route')).GET,
    };
    const get = async (name: keyof typeof files, query = '') => {
      const url = new URL(`http://localhost/x?${query}`);
      return files[name]({ nextUrl: url } as unknown as NextRequest);
    };
    for (const name of ['payments', 'orders', 'reports'] as const) {
      signInAs(null);
      expect((await get(name)).status).toBe(401);
      signInAs({ ...s.grocer, role: 'CUSTOMER' });
      expect((await get(name)).status).toBe(401);
    }
    signInAs(s.grocer);
    const payments = await (await get('payments', 'section=CAFE')).text();
    expect(payments).not.toContain(s.cafe.orderNumber);
    expect(await (await get('payments')).text()).not.toContain(s.mixed.orderNumber);
    expect(await (await get('orders')).text()).not.toContain(s.cafe.orderNumber);
    expect(await (await get('reports', 'kind=products')).text()).not.toContain('Cake');
  });

  it('refunded sales come off the figures; refunding an accidental second charge does not', async () => {
    const period = reportPeriod();
    const total = async () => (await salesOverTime(s.admin, period)).reduce((n, d) => n + d.kobo, 0);
    const before = await total();
    const tx = await prisma.paymentTransaction.findFirstOrThrow({ where: { orderId: s.cafe.id } });
    await prisma.paymentTransaction.create({
      data: { orderId: s.cafe.id, provider: 'MONNIFY', environment: 'SANDBOX', status: 'REFUNDED', providerReference: 'dup', amountKobo: 1, amountPaidKobo: 999, refundedAmountKobo: 999 },
    });
    expect(await total()).toBe(before);
    await prisma.paymentTransaction.update({ where: { id: tx.id }, data: { status: 'REFUNDED', refundedAmountKobo: 50_000 } });
    expect(await total()).toBe(before - 50_000);
    expect((await getDashboardData(s.admin)).revenue.today.totalKobo).toBe(before - 50_000);
  });
});

describe('what staff can do', () => {
  const act = async (name: keyof typeof import('@/app/admin/orders/actions'), fields: Record<string, string>) =>
    (await import('@/app/admin/orders/actions'))[name]({}, form(fields));

  it('nothing without a sign-in: every order action turns visitors away', async () => {
    const actions = await import('@/app/admin/orders/actions');
    for (const action of Object.values(actions)) {
      await expect(action({}, form({}))).rejects.toThrow(/NEXT_REDIRECT/);
    }
  });

  it('move orders that are entirely theirs, and no others', async () => {
    const s = await shop();
    signInAs(s.grocer);
    expect(await act('updateOrderStatus', { orderId: s.grocery.id, status: 'PREPARING' })).toMatchObject({ ok: true });
    for (const o of [s.cafe, s.mixed]) {
      expect(await act('updateOrderStatus', { orderId: o.id, status: 'PREPARING' })).toMatchObject({ ok: false });
      expect((await orderRow(o.id)).status).toBe('RECEIVED');
    }
    signInAs(s.both);
    expect(await act('updateOrderStatus', { orderId: s.mixed.id, status: 'PREPARING' })).toMatchObject({ ok: true });
  });

  it('cannot mark an order paid by posting a status', async () => {
    const admin = await user('ADMIN');
    signInAs(admin);
    const order = await placeWhatsapp([line(await product('CAFE'))]);
    for (const status of ['RECEIVED', 'PAID', 'PENDING_PAYMENT', '']) {
      expect(await act('updateOrderStatus', { orderId: order.id, status })).toMatchObject({ ok: false });
    }
    expect((await orderRow(order.id)).paidAt).toBeNull();
  });

  it('cannot refund or record bank transfers: administrators only', async () => {
    const s = await shop();
    const tx = await prisma.paymentTransaction.findFirstOrThrow({ where: { orderId: s.grocery.id } });
    signInAs(s.grocer);
    await expect(act('updateRefund', { transactionId: tx.id, step: 'request' })).rejects.toThrow(/NEXT_REDIRECT/);
    await expect(act('recordTransfer', { orderId: s.grocery.id })).rejects.toThrow(/NEXT_REDIRECT/);
    expect((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: tx.id } })).status).toBe('PAID');

    signInAs(s.admin);
    const refund = { transactionId: tx.id, step: 'complete', refundReference: 'RF-1' };
    expect(await act('updateRefund', { ...refund, amountNaira: '999999' })).toMatchObject({ ok: false });
    expect(await act('updateRefund', { ...refund, amountNaira: '1000' })).toMatchObject({ ok: true });
    expect(await act('updateRefund', { ...refund, amountNaira: '1000' })).toMatchObject({ ok: false });
    expect(await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: tx.id } })).toMatchObject({ status: 'REFUNDED', refundedAmountKobo: 100_000 });
  });
});

describe('catalogue actions', () => {
  const fields = (p: Shop['rice'], over: Record<string, string> = {}) => ({
    id: p.id, section: p.section, categoryId: p.categoryId, name: p.name, slug: p.slug, priceNaira: '5000', optionsJson: '[]', isAvailable: 'on', ...over,
  });
  const save = async (f: Record<string, string>) =>
    (await import('@/app/admin/catalog/actions')).saveProduct({}, form(f)).catch((e: Error) => {
      if (/NEXT_REDIRECT/.test(e.message)) return { ok: true, message: 'saved' };
      throw e;
    });

  it('staff cannot edit another section by claiming it is theirs', async () => {
    const s = await shop();
    signInAs(s.barista);
    const own = await prisma.category.findFirstOrThrow({ where: { section: 'CAFE' } });
    const result = await save(fields(s.rice, { section: 'CAFE', categoryId: own.id, priceNaira: '1' }));
    expect(result).toMatchObject({ ok: false });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: s.rice.id } })).priceKobo).toBe(500_000);
  });

  it('a product cannot be filed under another section’s category', async () => {
    const s = await shop();
    signInAs(s.admin);
    expect(await save(fields(s.rice, { categoryId: s.cake.categoryId }))).toMatchObject({ ok: false });
  });

  it('unticking "On sale" takes the product off sale', async () => {
    const s = await shop();
    signInAs(s.admin);
    const { isAvailable: _off, ...rest } = fields(s.cake);
    expect(await save(rest)).toMatchObject({ ok: true });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: s.cake.id } })).isAvailable).toBe(false);
  });

  it('saving a product does not undo sales made while the form was open', async () => {
    const s = await shop();
    signInAs(s.admin);
    const before = await stockOf(s.rice.id);
    expect(await save(fields(s.rice, { trackInventory: 'on', stockOnHand: '999' }))).toMatchObject({ ok: true });
    expect(await stockOf(s.rice.id)).toEqual(before);
  });

  it('editing options keeps their ids, so carts that hold them still work', async () => {
    const s = await shop();
    signInAs(s.admin);
    const opt = await withOption(s.cake.id);
    const other = await withOption(s.rice.id);
    const [egg, fish] = opt.values;
    const optionsJson = JSON.stringify([
      {
        id: opt.id, name: 'Sauce choice', required: true, minSelect: 1, maxSelect: 1,
        values: [
          { id: fish!.id, label: 'Fish', priceDeltaNaira: 1200, isAvailable: true, isDefault: false },
          { id: egg!.id, label: 'Egg', priceDeltaNaira: 0, isAvailable: true, isDefault: true },
          // An id that belongs to another product must not be hijacked.
          { id: other.values[0]!.id, label: 'Liver', priceDeltaNaira: 0, isAvailable: true, isDefault: false },
        ],
      },
    ]);
    expect(await save(fields(s.cake, { optionsJson }))).toMatchObject({ ok: true });
    const after = await prisma.productOption.findMany({ where: { productId: s.cake.id }, include: { values: { orderBy: { sortOrder: 'asc' } } } });
    expect(after[0]).toMatchObject({ id: opt.id, name: 'Sauce choice' });
    expect(after[0]!.values.map((v) => v.id).slice(0, 2)).toEqual([fish!.id, egg!.id]);
    expect(after[0]!.values[0]!.priceDeltaKobo).toBe(120_000);
    expect(await prisma.productOptionValue.findUniqueOrThrow({ where: { id: other.values[0]!.id } })).toMatchObject({ label: 'Egg', optionId: other.id });
  });

  it('bulk prices skip products outside your sections', async () => {
    const s = await shop();
    signInAs(s.barista);
    const { bulkUpdatePrices } = await import('@/app/admin/catalog/actions');
    await bulkUpdatePrices({}, form({ [`price:${s.rice.id}`]: '1', [`price:${s.cake.id}`]: '1500' }));
    expect((await prisma.product.findUniqueOrThrow({ where: { id: s.rice.id } })).priceKobo).toBe(500_000);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: s.cake.id } })).priceKobo).toBe(150_000);
  });

  it('stock changes stay inside your sections and are not lost when made together', async () => {
    const s = await shop();
    const { adjustStock } = await import('@/app/admin/inventory/actions');
    signInAs(s.barista);
    expect(await adjustStock({}, form({ productId: s.rice.id, mode: 'count', amount: '0' }))).toMatchObject({ ok: false });
    signInAs(s.grocer);
    const { onHand } = await stockOf(s.rice.id);
    await Promise.all(Array.from({ length: 5 }, () => adjustStock({}, form({ productId: s.rice.id, mode: 'add', amount: '2' }))));
    expect((await stockOf(s.rice.id)).onHand).toBe(onHand + 10);
    expect(await adjustStock({}, form({ productId: s.rice.id, mode: 'remove', amount: '9999' }))).toMatchObject({ ok: false });
  });
});

describe('staff accounts', () => {
  it('only administrators can invite, and links work once', async () => {
    const { inviteStaff } = await import('@/app/admin/staff/actions');
    const { acceptAccessLink, findOpenInvite } = await import('@/server/staff-access');
    signInAs(await user('STAFF', ['CAFE']));
    await expect(inviteStaff({}, form({ email: 'x@example.com', role: 'ADMIN' }))).rejects.toThrow(/NEXT_REDIRECT/);

    signInAs(await user('ADMIN'));
    const invited = await inviteStaff({}, form({ email: 'New@Example.com', role: 'STAFF', sections: ['CAFE'] }));
    const token = new URL(invited.link!).searchParams.get('token')!;
    expect(await prisma.staffInvite.count({ where: { token } })).toBe(0); // only a hash is stored
    expect(await findOpenInvite(token)).toMatchObject({ email: 'new@example.com', sectionScopes: ['CAFE'] });

    const accept = () => acceptAccessLink({ token, name: 'New Person', password: 'a long enough one' });
    const results = await Promise.all([accept(), accept(), accept()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await findOpenInvite(token)).toBeNull();
    expect(await prisma.user.findUniqueOrThrow({ where: { email: 'new@example.com' } })).toMatchObject({ role: 'STAFF', sectionScopes: ['CAFE'] });
  });

  it('a password reset signs out existing sessions', async () => {
    const admin = await user('ADMIN');
    const staff = await user('STAFF', ['CAFE']);
    const { createAccessLink, acceptAccessLink } = await import('@/server/staff-access');
    const { link } = await createAccessLink({ email: staff.email, role: 'STAFF', sectionScopes: ['CAFE'], invitedById: admin.id });
    await acceptAccessLink({ token: new URL(link).searchParams.get('token')!, name: 'Same Person', password: 'another long one' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: staff.id } })).sessionVersion).toBe(staff.sessionVersion + 1);
  });

  it('nobody can change their own role, so an administrator always remains', async () => {
    const admin = await user('ADMIN');
    signInAs(admin);
    const { setStaffRole } = await import('@/app/admin/staff/actions');
    expect(await setStaffRole({}, form({ userId: admin.id, role: 'CUSTOMER' }))).toMatchObject({ ok: false });
  });

  it('settings are for administrators only', async () => {
    const { saveSettings, savePickupLocation } = await import('@/app/admin/settings/actions');
    signInAs(await user('STAFF', ['CAFE']));
    await expect(saveSettings({}, form({}))).rejects.toThrow(/NEXT_REDIRECT/);
    await expect(savePickupLocation({}, form({}))).rejects.toThrow(/NEXT_REDIRECT/);
  });
});

describe('rate limiting', () => {
  it('counts across parallel requests and starts again after the window', async () => {
    const { rateLimit } = await import('@/server/rate-limit');
    const results = await Promise.all(Array.from({ length: 20 }, () => rateLimit('k', 5, 60_000)));
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect((await rateLimit('other', 5, 60_000)).ok).toBe(true);
    await prisma.rateLimitBucket.updateMany({ data: { resetAt: new Date(Date.now() - 1000) } });
    expect((await rateLimit('k', 5, 60_000)).ok).toBe(true);
  });

  it('stores no address or email in readable form', async () => {
    const { limits } = await import('@/server/rate-limit');
    await limits.login('someone@example.com');
    const keys = (await prisma.rateLimitBucket.findMany()).map((b) => b.key).join(' ');
    expect(keys).not.toMatch(/someone|203\.0\.113/);
  });

  it('refuses when it cannot count', async () => {
    const { rateLimit } = await import('@/server/rate-limit');
    vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('db down'));
    expect((await rateLimit('k', 5, 1000)).ok).toBe(false);
  });
});

describe('photo upload', () => {
  const send = async (file: File | null, headers: Record<string, string> = { origin: 'http://localhost:3000', host: 'localhost:3000' }, section = 'CAFE') => {
    const { POST } = await import('@/app/api/admin/uploads/route');
    const body = new FormData();
    if (file) body.set('file', file);
    body.set('section', section);
    return POST(new Request('http://localhost:3000/api/admin/uploads', { method: 'POST', body, headers }));
  };
  const text = new File(['<svg onload="alert(1)">'], 'photo.png', { type: 'image/png' });

  it('needs a signed-in member of that section, on this site', async () => {
    expect((await send(text)).status).toBe(401);
    signInAs(await user('STAFF', ['CAFE']));
    expect((await send(text, { origin: 'https://evil.example', host: 'localhost:3000' })).status).toBe(403);
    expect((await send(text, { host: 'localhost:3000' })).status).toBe(403);
    expect((await send(text, undefined, 'RESTAURANT')).status).toBe(403);
    expect((await send(null)).status).toBe(400);
  });

  it('looks at the bytes, not the name', async () => {
    signInAs(await user('ADMIN'));
    const res = await send(text);
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: expect.stringMatching(/JPG, PNG or WebP/) });
  });
});
