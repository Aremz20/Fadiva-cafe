import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '@/env';
import { clearMonnifyTokenCache, MonnifyProvider } from '@/server/payments/monnify';
import { callbackSignature, OpayProvider } from '@/server/payments/opay';
import { configuredProviders, getPaymentProvider, paymentsAreMocked } from '@/server/payments/registry';
import { amountMatches, koboToNairaNumber, nairaNumberToKobo, parseKobo, parseNairaToKobo, safeEqualHex } from '@/server/payments/util';
import { returnReference } from '@/lib/return-reference';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  clearMonnifyTokenCache();
});
afterEach(() => vi.unstubAllGlobals());
const bodyOf = (call: number) => JSON.parse(String(fetchMock.mock.calls[call]![1].body));
const headersOf = (call: number) => fetchMock.mock.calls[call]![1].headers as Record<string, string>;

describe('amounts', () => {
  it('converts kobo <-> naira', () => {
    expect(koboToNairaNumber(150000)).toBe(1500);
    expect(nairaNumberToKobo(19.99)).toBe(1999);
  });
  it('must match to the kobo', () => {
    expect(amountMatches(150000, 150000)).toBe(true);
    for (const wrong of [149999, 150001, 100000, 0, null, Number.NaN]) expect(amountMatches(150000, wrong)).toBe(false);
  });
  it('reads numbers and numeric strings, and nothing else', () => {
    expect(parseNairaToKobo('100.00')).toBe(10000);
    expect(parseNairaToKobo(2500.5)).toBe(250050);
    expect(parseKobo('49160')).toBe(49160);
    for (const bad of ['', 'abc', '1e9', '-5', -5, null, undefined, {}, '49.5']) expect(parseKobo(bad)).toBeNull();
  });
  it('compares digests safely', () => {
    expect(safeEqualHex('ab12', 'AB12')).toBe(true);
    for (const [a, b] of [['ab12', 'ab13'], ['', ''], ['ab', 'zz'], ['ab12', 'ab']]) expect(safeEqualHex(a!, b!)).toBe(false);
  });
});

it('uses the real providers unless mock mode is on', () => {
  expect(paymentsAreMocked).toBe(false);
  expect(getPaymentProvider('OPAY')).toBeInstanceOf(OpayProvider);
  expect(configuredProviders()).toEqual(['OPAY', 'MONNIFY']);
});

describe('OPay', () => {
  const opay = new OpayProvider();
  const payload = {
    amount: '49160', channel: 'Web', country: 'NG', currency: 'NGN', instrumentType: 'BankCard', reference: '10023',
    refunded: false, status: 'SUCCESS', timestamp: '2022-05-07T06:20:46Z', token: '220507145660712931829',
    transactionId: '220507145660712931829',
  };
  const webhook = (p: Record<string, unknown>, key = env.OPAY_PRIVATE_KEY) => ({
    rawBody: JSON.stringify({ payload: p, sha512: callbackSignature(p, key), type: 'transaction-status' }),
    headers: new Headers(),
  });

  it("signs callbacks exactly as in OPay's published example", () => {
    // Key, payload and digest from documentation.opaycheckout.com/callback-signature
    expect(callbackSignature(payload, 'OPAYPRV16498196872570.13953388019021462')).toBe(
      '9f605d69f04e94172875dc156537071cead060bbcaeaca94a7b8805af9f89611e2fdf6836713c9c90b028ca7e4470b1356e996975f2abc862315aaa9b7f2ae2d',
    );
  });

  it('accepts a genuine callback and reads the kobo amount from its string', async () => {
    expect(await opay.handleWebhook(webhook(payload))).toMatchObject({
      signatureValid: true, status: 'PAID', reference: '10023', amountPaidKobo: 49160, providerTransactionId: '220507145660712931829',
    });
  });

  it('refuses a changed amount, a wrong key, a missing signature and rubbish', async () => {
    const good = webhook(payload);
    const bad = [
      { ...good, rawBody: good.rawBody.replace('49160', '1') },
      webhook(payload, 'attacker-key'),
      { rawBody: JSON.stringify({ payload }), headers: new Headers() },
      { rawBody: 'not json', headers: new Headers() },
      { rawBody: 'null', headers: new Headers() },
      { rawBody: '{"payload":"x"}', headers: new Headers() },
    ];
    for (const input of bad) expect((await opay.handleWebhook(input)).signatureValid).toBe(false);
  });

  it('gives pending, success and refund notices of one payment different ids', async () => {
    const ids = await Promise.all(
      [{ ...payload, status: 'PENDING' }, payload, { ...payload, refunded: true }].map(async (p) => (await opay.handleWebhook(webhook(p))).eventId),
    );
    expect(new Set(ids).size).toBe(3);
    expect((await opay.handleWebhook(webhook({ ...payload, refunded: true }))).status).toBe('REVERSED');
  });

  it('creates a checkout with the documented fields', async () => {
    fetchMock.mockResolvedValue(json({ code: '00000', message: 'SUCCESSFUL', data: { reference: 'R1', orderNo: 'O1', cashierUrl: 'https://pay' } }));
    const result = await opay.initiate({
      reference: 'R1', orderNumber: 'FDV-1', amountKobo: 250000, currency: 'NGN',
      customer: { name: 'Ada', email: 'a@example.com' }, callbackUrl: 'http://localhost:3000/checkout/return?ref=R1',
    });
    expect(result).toMatchObject({ checkoutUrl: 'https://pay', providerTransactionId: 'O1' });
    expect(fetchMock.mock.calls[0]![0]).toBe('https://testapi.opaycheckout.com/api/v1/international/cashier/create');
    expect(headersOf(0)).toMatchObject({ Authorization: 'Bearer OPAYPUB-TEST', MerchantId: 'TEST_MERCHANT' });
    expect(bodyOf(0)).toMatchObject({
      reference: 'R1', country: 'NG', amount: { total: 250000, currency: 'NGN' }, product: { name: expect.any(String), description: expect.any(String) },
      callbackUrl: 'http://localhost:3000/api/payments/opay/webhook',
    });
  });

  it('asks for the status by OUR reference, signed with HMAC-SHA512', async () => {
    fetchMock.mockResolvedValue(json({ code: '00000', message: 'SUCCESSFUL', data: { reference: 'R1', orderNo: 'O1', status: 'SUCCESS', amount: { total: 250000, currency: 'NGN' } } }));
    const result = await opay.verify({ reference: 'R1', providerTransactionId: 'O1' });
    expect(bodyOf(0)).toEqual({ country: 'NG', reference: 'R1' });
    const sent = String(fetchMock.mock.calls[0]![1].body);
    expect(headersOf(0).Authorization).toBe(`Bearer ${createHmac('sha512', env.OPAY_PRIVATE_KEY).update(sent).digest('hex')}`);
    expect(result).toMatchObject({ status: 'PAID', amountPaidKobo: 250000, currency: 'NGN', reference: 'R1' });
  });

  it.each([['INITIAL', 'PENDING'], ['PENDING', 'PENDING'], ['FAIL', 'FAILED'], ['CLOSE', 'ABANDONED'], [undefined, 'FAILED']])(
    'reads status %s as %s, with nothing paid',
    async (raw, status) => {
      fetchMock.mockResolvedValue(json({ code: '00000', message: 'ok', data: { status: raw, amount: { total: 250000, currency: 'NGN' } } }));
      expect(await opay.verify({ reference: 'R', providerTransactionId: null })).toMatchObject({ status, amountPaidKobo: null });
    },
  );

  it('raises an error, never a result, when OPay fails or answers nonsense', async () => {
    for (const res of [json({ code: '02000', message: 'bad' }), new Response('<html>', { status: 502 }), json({}, 200)]) {
      fetchMock.mockResolvedValueOnce(res);
      await expect(opay.verify({ reference: 'R', providerTransactionId: null })).rejects.toThrow(/OPAY/);
    }
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));
    await expect(opay.verify({ reference: 'R', providerTransactionId: null })).rejects.toThrow(/network error/);
  });
});

describe('Monnify', () => {
  const monnify = new MonnifyProvider();
  const envelope = (responseBody: unknown) => json({ requestSuccessful: true, responseMessage: 'success', responseCode: '0', responseBody });
  const login = () => envelope({ accessToken: 'T', expiresIn: 3600 });
  const webhook = (body: unknown, key: string | null = env.MONNIFY_SECRET_KEY) => {
    const rawBody = JSON.stringify(body);
    return {
      rawBody,
      headers: new Headers(key ? { 'monnify-signature': createHmac('sha512', key).update(rawBody).digest('hex') } : {}),
    };
  };
  const success = {
    eventType: 'SUCCESSFUL_TRANSACTION',
    eventData: { paymentReference: 'R1', transactionReference: 'MNFY|1', amountPaid: 2500, paymentStatus: 'PAID' },
  };

  it("signs as in Monnify's documented method, and reads naira as kobo", async () => {
    expect(await monnify.handleWebhook(webhook(success))).toMatchObject({
      signatureValid: true, status: 'PAID', reference: 'R1', amountPaidKobo: 250000, providerTransactionId: 'MNFY|1',
    });
  });

  it('refuses a wrong signature or a changed body', async () => {
    expect((await monnify.handleWebhook(webhook(success, 'attacker'))).signatureValid).toBe(false);
    const good = webhook(success);
    expect((await monnify.handleWebhook({ ...good, rawBody: good.rawBody.replace('2500', '25') })).signatureValid).toBe(false);
  });

  it('in sandbox only, lets an unsigned notice through as a nudge (Monnify does not sign those)', async () => {
    expect((await monnify.handleWebhook(webhook(success, null))).signatureValid).toBe(true);
    vi.resetModules();
    vi.stubEnv('PAYMENT_ENV', 'live');
    const live = new (await import('@/server/payments/monnify')).MonnifyProvider();
    expect((await live.handleWebhook(webhook(success, null))).signatureValid).toBe(false);
    expect((await live.handleWebhook(webhook(success))).signatureValid).toBe(true);
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('gives a payment and its refund different ids', async () => {
    const refund = { eventType: 'SUCCESSFUL_REFUND', eventData: { transactionReference: 'MNFY|1', refundReference: 'RF' } };
    const [a, b] = [await monnify.handleWebhook(webhook(success)), await monnify.handleWebhook(webhook(refund))];
    expect(a.eventId).not.toBe(b.eventId);
    expect(b).toMatchObject({ status: 'REVERSED', reference: null, providerTransactionId: 'MNFY|1', refundFailed: false });
    expect((await monnify.handleWebhook(webhook({ ...refund, eventType: 'FAILED_REFUND' }))).refundFailed).toBe(true);
  });

  it('knows a declined card uses up the payment page', async () => {
    const ask = async (body: object) => {
      fetchMock.mockResolvedValueOnce(envelope(body));
      return (await monnify.verify({ reference: 'R1', providerTransactionId: 'MNFY|1' })).checkoutSpent;
    };
    fetchMock.mockResolvedValueOnce(login());
    expect(await ask({ paymentStatus: 'PENDING', cardDetails: null })).toBe(false);
    expect(await ask({ paymentStatus: 'PENDING', cardDetails: { last4: '0007' } })).toBe(true);
    expect(await ask({ paymentStatus: 'PAID', amountPaid: '1.00', cardDetails: { last4: '1111' } })).toBe(false);
  });

  it('reads the status API, whose amounts are strings', async () => {
    fetchMock.mockResolvedValueOnce(login()).mockResolvedValueOnce(
      envelope({ paymentStatus: 'PAID', amountPaid: '100.00', totalPayable: '100.00', currency: 'NGN', transactionReference: 'MNFY|1', paymentReference: 'R1' }),
    );
    expect(await monnify.verify({ reference: 'R1', providerTransactionId: 'MNFY|1' })).toMatchObject({
      status: 'PAID', amountPaidKobo: 10000, currency: 'NGN', reference: 'R1',
    });
    expect(fetchMock.mock.calls[1]![0]).toBe('https://sandbox.monnify.com/api/v2/transactions/MNFY%7C1');
  });

  it('looks up by our reference when it never learned theirs', async () => {
    fetchMock.mockResolvedValueOnce(login()).mockResolvedValueOnce(envelope({ paymentStatus: 'PENDING' }));
    expect((await monnify.verify({ reference: 'R1', providerTransactionId: null })).status).toBe('PENDING');
    expect(fetchMock.mock.calls[1]![0]).toContain('/api/v2/merchant/transactions/query?paymentReference=R1');
  });

  it.each([
    ['OVERPAID', 'PAID'], ['PARTIALLY_PAID', 'PAID'], ['UNDERPAID', 'PAID'], ['PENDING', 'PENDING'], ['EXPIRED', 'ABANDONED'],
    ['CANCELLED', 'ABANDONED'], ['FAILED', 'FAILED'], ['REVERSED', 'REVERSED'], ['REFUNDED', 'REVERSED'], ['SOMETHING_NEW', 'FAILED'],
  ])('reads %s as %s', async (raw, status) => {
    fetchMock.mockResolvedValueOnce(login()).mockResolvedValueOnce(envelope({ paymentStatus: raw, amountPaid: '10.00' }));
    expect((await monnify.verify({ reference: 'R', providerTransactionId: 'M' })).status).toBe(status);
  });

  it('signs in once and re-uses the token, but signs in again if it is rejected', async () => {
    fetchMock
      .mockResolvedValueOnce(login())
      .mockResolvedValueOnce(envelope({ paymentStatus: 'PENDING' }))
      .mockResolvedValueOnce(envelope({ paymentStatus: 'PENDING' }))
      .mockResolvedValueOnce(json({ requestSuccessful: false, responseMessage: 'expired' }, 401))
      .mockResolvedValueOnce(login())
      .mockResolvedValueOnce(envelope({ paymentStatus: 'PAID', amountPaid: '1.00' }));
    const ask = () => monnify.verify({ reference: 'R', providerTransactionId: 'M' });
    await ask();
    await ask();
    expect((await ask()).status).toBe('PAID');
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/login'))).toHaveLength(2);
  });

  it('sends naira when starting a payment', async () => {
    fetchMock.mockResolvedValueOnce(login()).mockResolvedValueOnce(envelope({ transactionReference: 'MNFY|2', paymentReference: 'R1', checkoutUrl: 'https://pay' }));
    await monnify.initiate({
      reference: 'R1', orderNumber: 'FDV-1', amountKobo: 250050, currency: 'NGN', customer: { name: 'Ada', email: 'a@example.com' }, callbackUrl: 'http://x',
    });
    expect(bodyOf(1)).toMatchObject({ amount: 2500.5, currencyCode: 'NGN', contractCode: '1234567890', paymentReference: 'R1', redirectUrl: 'http://x' });
  });
});

it.each([
  ['R-1', 'R-1'],
  ['R-1?paymentReference=R-1', 'R-1'], // what Monnify's sandbox really sends
  [['R-1', 'theirs'], 'R-1'],
  [undefined, null],
  ['', null],
  ['x'.repeat(101), null],
])('finds our reference in the return address: %j', (ref, expected) => {
  expect(returnReference(ref)).toBe(expected);
});
