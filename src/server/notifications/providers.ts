import 'server-only';
import { env, isProduction } from '@/env';
import { toInternationalDigits } from '@/lib/phone';

/**
 * Email and SMS drivers behind two small interfaces. Which one runs is decided
 * by NOTIFICATIONS_EMAIL_DRIVER / NOTIFICATIONS_SMS_DRIVER. A driver must throw
 * when a message was not accepted: the caller records it, never hides it.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}
export interface SmsMessage {
  to: string;
  text: string;
}
export interface EmailProvider {
  /** False when messages only reach the server log. */
  readonly delivers: boolean;
  send(message: EmailMessage): Promise<{ id: string }>;
}
export interface SmsProvider {
  readonly delivers: boolean;
  send(message: SmsMessage): Promise<{ id: string }>;
}

const TIMEOUT_MS = 8_000;

class ConsoleEmailProvider implements EmailProvider {
  readonly delivers = false;
  async send(message: EmailMessage) {
    // Message bodies hold private order links, so production logs only say that
    // a message was skipped.
    if (!isProduction) console.info(`[email:console] → ${message.to} | ${message.subject}\n${message.text}`);
    return { id: `console-${Date.now()}` };
  }
}
class ConsoleSmsProvider implements SmsProvider {
  readonly delivers = false;
  async send(message: SmsMessage) {
    if (!isProduction) console.info(`[sms:console] → ${message.to} | ${message.text}`);
    return { id: `console-${Date.now()}` };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly delivers = true;
  async send(message: EmailMessage) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.RESEND_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        reply_to: message.replyTo,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) throw new Error(`Resend ${res.status}: ${body.message ?? 'message not accepted'}`);
    return { id: body.id };
  }
}

export class TermiiSmsProvider implements SmsProvider {
  readonly delivers = true;
  async send(message: SmsMessage) {
    const to = toInternationalDigits(message.to);
    if (!to) throw new Error('Not a usable phone number');
    const res = await fetch(`${env.TERMII_BASE_URL.replace(/\/+$/, '')}/api/sms/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: env.TERMII_API_KEY,
        to,
        from: env.TERMII_SENDER_ID,
        sms: message.text,
        type: 'plain',
        channel: env.TERMII_CHANNEL,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as { message_id?: string; message?: string };
    if (!res.ok || !body.message_id) throw new Error(`Termii ${res.status}: ${body.message ?? 'message not accepted'}`);
    return { id: body.message_id };
  }
}

export function getEmailProvider(): EmailProvider {
  return env.NOTIFICATIONS_EMAIL_DRIVER === 'resend' ? new ResendEmailProvider() : new ConsoleEmailProvider();
}
export function getSmsProvider(): SmsProvider {
  return env.NOTIFICATIONS_SMS_DRIVER === 'termii' ? new TermiiSmsProvider() : new ConsoleSmsProvider();
}
