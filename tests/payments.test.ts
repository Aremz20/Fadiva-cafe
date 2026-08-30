import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MonnifyProvider } from '@/server/payments/monnify';
import { OpayProvider } from '@/server/payments/opay';
import { amountMatches, koboToNairaNumber, nairaNumberToKobo } from '@/server/payments/util';

const OPAY_KEY = 'OPAYPRV-TEST-KEY';
const MONNIFY_KEY = 'monnify-secret-key';

describe('payment util', () => {
  it('converts kobo <-> naira', () => {
    expect(koboToNairaNumber(150000)).toBe(1500);
    expect(nairaNumberToKobo(1500)).toBe(150000);
    expect(nairaNumberToKobo(19.99)).toBe(1999);
  });

  it('amountMatches tolerates 1 kobo, rejects tampering and nulls', () => {
    expect(amountMatches(150000, 150000)).toBe(true);
    expect(amountMatches(150000, 149999)).toBe(true);
    expect(amountMatches(150000, 100000)).toBe(false);
    expect(amountMatches(150000, null)).toBe(false);
  });
});

describe('provider configuration', () => {
  it('reports configured when sandbox creds are present', () => {
    expect(new OpayProvider().isConfigured()).toBe(true);
    expect(new MonnifyProvider().isConfigured()).toBe(true);
  });
});

describe('OpayProvider.handleWebhook', () => {
  const provider = new OpayProvider();

  function build(payload: Record<string, unknown>, key = OPAY_KEY) {
    const sha512 = createHmac('sha512', key).update(JSON.stringify(payload)).digest('hex');
    const rawBody = JSON.stringify({ payload, sha512, type: 'transaction-status' });
    return { rawBody, headers: new Headers() };
  }

  it('accepts a correctly signed event and normalises it', async () => {
    const res = await provider.handleWebhook(
      build({
        reference: 'FDV-FDV-20260830-0007-OPAY',
        status: 'SUCCESS',
        amount: { total: 250000, currency: 'NGN' },
        transactionId: 'OPAY-TXN-1',
      }),
    );
    expect(res.signatureValid).toBe(true);
    expect(res.status).toBe('PAID');
    expect(res.reference).toBe('FDV-FDV-20260830-0007-OPAY');
    expect(res.amountPaidKobo).toBe(250000);
    expect(res.providerTransactionId).toBe('OPAY-TXN-1');
    expect(res.eventId).toBe('OPAY-TXN-1');
  });

  it('rejects a tampered signature', async () => {
    const good = build({ reference: 'x', status: 'SUCCESS' });
    const tampered = {
      rawBody: good.rawBody.replace('"status":"SUCCESS"', '"status":"FAILED"'),
      headers: new Headers(),
    };
    const res = await provider.handleWebhook(tampered);
    expect(res.signatureValid).toBe(false);
  });

  it('rejects a wrong-key signature', async () => {
    const res = await provider.handleWebhook(
      build({ reference: 'x', status: 'SUCCESS' }, 'attacker-key'),
    );
    expect(res.signatureValid).toBe(false);
  });

  it('maps pending / abandoned statuses', async () => {
    expect((await provider.handleWebhook(build({ status: 'PENDING' }))).status).toBe('PENDING');
    expect((await provider.handleWebhook(build({ status: 'EXPIRED' }))).status).toBe('ABANDONED');
  });
});

describe('MonnifyProvider.handleWebhook', () => {
  const provider = new MonnifyProvider();

  function build(body: Record<string, unknown>, key = MONNIFY_KEY) {
    const rawBody = JSON.stringify(body);
    const signature = createHmac('sha512', key).update(rawBody).digest('hex');
    return { rawBody, headers: new Headers({ 'monnify-signature': signature }) };
  }

  it('accepts a correctly signed successful transaction and converts naira->kobo', async () => {
    const res = await provider.handleWebhook(
      build({
        eventType: 'SUCCESSFUL_TRANSACTION',
        eventData: {
          paymentReference: 'FDV-FDV-20260830-0007-MONNIFY',
          transactionReference: 'MNFY|123',
          amountPaid: 2500,
          paymentStatus: 'PAID',
        },
      }),
    );
    expect(res.signatureValid).toBe(true);
    expect(res.status).toBe('PAID');
    expect(res.reference).toBe('FDV-FDV-20260830-0007-MONNIFY');
    expect(res.amountPaidKobo).toBe(250000);
    expect(res.providerTransactionId).toBe('MNFY|123');
    expect(res.eventId).toBe('MNFY|123');
  });

  it('rejects a missing/incorrect signature', async () => {
    const res = await provider.handleWebhook(
      build({ eventType: 'SUCCESSFUL_TRANSACTION', eventData: {} }, 'attacker-key'),
    );
    expect(res.signatureValid).toBe(false);
  });

  it('flags a tampered amount as signature-invalid', async () => {
    const good = build({
      eventType: 'SUCCESSFUL_TRANSACTION',
      eventData: { paymentReference: 'r', amountPaid: 2500 },
    });
    const tampered = {
      rawBody: good.rawBody.replace('"amountPaid":2500', '"amountPaid":25'),
      headers: good.headers,
    };
    const res = await provider.handleWebhook(tampered);
    expect(res.signatureValid).toBe(false);
  });

  it('maps explicit paymentStatus values', async () => {
    const pending = await provider.handleWebhook(
      build({ eventType: 'TX', eventData: { paymentReference: 'r', paymentStatus: 'PENDING' } }),
    );
    expect(pending.status).toBe('PENDING');
    const failed = await provider.handleWebhook(
      build({ eventType: 'TX', eventData: { paymentReference: 'r', paymentStatus: 'FAILED' } }),
    );
    expect(failed.status).toBe('FAILED');
    const expired = await provider.handleWebhook(
      build({ eventType: 'TX', eventData: { paymentReference: 'r', paymentStatus: 'EXPIRED' } }),
    );
    expect(expired.status).toBe('ABANDONED');
  });
});
