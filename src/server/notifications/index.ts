import 'server-only';
import { env } from '@/env';
import { formatNaira } from '@/lib/money';

/**
 * Notification abstraction. The actual SMS/email provider is plugged in behind
 * this interface — swap the driver env vars and add an implementation; no call
 * site changes. Default drivers just log to the server console.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SmsMessage {
  to: string; // E.164 preferred, e.g. +234803...
  text: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<{ id: string }>;
}
export interface SmsProvider {
  send(message: SmsMessage): Promise<{ id: string }>;
}

class ConsoleEmailProvider implements EmailProvider {
  async send(message: EmailMessage) {
    // eslint-disable-next-line no-console
    console.info(`[email:console] → ${message.to} | ${message.subject}\n${message.text}`);
    return { id: `console-${Date.now()}` };
  }
}

class ConsoleSmsProvider implements SmsProvider {
  async send(message: SmsMessage) {
    // eslint-disable-next-line no-console
    console.info(`[sms:console] → ${message.to} | ${message.text}`);
    return { id: `console-${Date.now()}` };
  }
}

// --- Resend / Termii stubs: implement `send`, then switch the driver env var. ---
class ResendEmailProvider implements EmailProvider {
  async send(_message: EmailMessage): Promise<{ id: string }> {
    throw new Error(
      'ResendEmailProvider not implemented. Add the Resend API call here and set NOTIFICATIONS_EMAIL_DRIVER=resend.',
    );
  }
}
class TermiiSmsProvider implements SmsProvider {
  async send(_message: SmsMessage): Promise<{ id: string }> {
    throw new Error(
      'TermiiSmsProvider not implemented. Add the Termii API call here and set NOTIFICATIONS_SMS_DRIVER=termii.',
    );
  }
}

export function getEmailProvider(): EmailProvider {
  return env.NOTIFICATIONS_EMAIL_DRIVER === 'resend'
    ? new ResendEmailProvider()
    : new ConsoleEmailProvider();
}
export function getSmsProvider(): SmsProvider {
  return env.NOTIFICATIONS_SMS_DRIVER === 'termii'
    ? new TermiiSmsProvider()
    : new ConsoleSmsProvider();
}

// ─────────────────────────────────────────────────────────────────────────────
// Domain-level notification helpers
// ─────────────────────────────────────────────────────────────────────────────

interface OrderNotificationInput {
  orderNumber: string;
  customerName: string;
  email?: string | null;
  phone?: string | null;
  totalKobo: number;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
}

export async function notifyOrderConfirmed(order: OrderNotificationInput): Promise<void> {
  const total = formatNaira(order.totalKobo);
  const fulfil = order.fulfillmentType === 'DELIVERY' ? 'for delivery' : 'for pickup';
  const trackUrl =
    order.email && process.env.NEXT_PUBLIC_APP_URL
      ? ` Track it: ${process.env.NEXT_PUBLIC_APP_URL}/track?order=${encodeURIComponent(
          order.orderNumber,
        )}&email=${encodeURIComponent(order.email)}`
      : '';
  const line = `Hi ${order.customerName}, we've received your Fadiva order ${order.orderNumber} (${total}) ${fulfil}. We'll let you know when it's ready.${trackUrl}`;

  const tasks: Promise<unknown>[] = [];
  if (order.email) {
    tasks.push(
      getEmailProvider().send({
        to: order.email,
        subject: `Fadiva order ${order.orderNumber} confirmed`,
        text: line,
      }),
    );
  }
  if (order.phone) {
    tasks.push(getSmsProvider().send({ to: order.phone, text: line }));
  }
  await Promise.allSettled(tasks);
}

export async function notifyOrderStatus(
  order: OrderNotificationInput,
  status: string,
): Promise<void> {
  const line = `Fadiva order ${order.orderNumber}: status is now "${status}".`;
  const tasks: Promise<unknown>[] = [];
  if (order.email)
    tasks.push(
      getEmailProvider().send({
        to: order.email,
        subject: `Fadiva order ${order.orderNumber} — ${status}`,
        text: line,
      }),
    );
  if (order.phone) tasks.push(getSmsProvider().send({ to: order.phone, text: line }));
  await Promise.allSettled(tasks);
}
