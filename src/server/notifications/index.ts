import 'server-only';
import type { NotificationStatus } from '@prisma/client';
import { env } from '@/env';
import { formatBusiness } from '@/lib/business-time';
import { deliveryFeePending } from '@/lib/delivery-fee';
import { formatNaira } from '@/lib/money';
import { ORDER_STATUS_LABEL, type OrderStatusName } from '@/lib/order-status';
import { realOrNull } from '@/lib/placeholder';
import { prisma } from '@/lib/prisma';
import { getDisplaySettings } from '@/server/settings';
import { getEmailProvider, getSmsProvider, type EmailMessage } from './providers';
import { renderEmail, type EmailContent } from './templates';

export { getEmailProvider, getSmsProvider } from './providers';

/**
 * Who gets told what. Nothing here throws: a customer's paid order must not
 * fail because an email did. Every attempt is written to NotificationLog, so a
 * failure shows on the order page in the admin and can be sent again.
 */
interface Attempt {
  kind: string;
  orderId?: string;
}

async function record(
  channel: 'email' | 'sms',
  attempt: Attempt,
  recipient: string,
  status: NotificationStatus,
  error?: string,
) {
  if (status === 'FAILED') console.error(`[notify] ${channel} ${attempt.kind} failed: ${error}`);
  await prisma.notificationLog
    .create({
      data: { channel, kind: attempt.kind, recipient, status, error: error?.slice(0, 500), orderId: attempt.orderId },
    })
    .catch((err) => console.error('[notify] could not record the attempt', err));
}

async function sendEmail(message: EmailMessage, attempt: Attempt): Promise<NotificationStatus> {
  const provider = getEmailProvider();
  for (let tries = 1; ; tries++) {
    try {
      await provider.send(message);
      const status = provider.delivers ? 'SENT' : 'SKIPPED';
      await record('email', attempt, message.to, status, provider.delivers ? undefined : 'No email provider is configured');
      return status;
    } catch (err) {
      if (tries < 2) continue; // one retry covers a dropped connection
      await record('email', attempt, message.to, 'FAILED', err instanceof Error ? err.message : String(err));
      return 'FAILED';
    }
  }
}

async function sendSms(to: string, text: string, attempt: Attempt): Promise<NotificationStatus> {
  const provider = getSmsProvider();
  if (!provider.delivers) {
    await provider.send({ to, text }); // SMS is optional: no provider is not worth a log row
    return 'SKIPPED';
  }
  try {
    await provider.send({ to, text }); // not retried: a duplicate SMS costs money
    await record('sms', attempt, to, 'SENT');
    return 'SENT';
  } catch (err) {
    await record('sms', attempt, to, 'FAILED', err instanceof Error ? err.message : String(err));
    return 'FAILED';
  }
}

export function orderUrl(accessToken: string): string {
  return `${env.NEXT_PUBLIC_APP_URL}/order/${accessToken}`;
}

async function loadOrder(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, pickupLocation: true },
  });
}
type LoadedOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

function orderRows(order: LoadedOrder): [string, string][] {
  return [
    ...order.items.map((i): [string, string] => [`${i.quantity} × ${i.nameSnapshot}`, formatNaira(i.lineTotalKobo)]),
    ...(order.packagingFeeKobo > 0 ? [['Packaging', formatNaira(order.packagingFeeKobo)] as [string, string]] : []),
    ...(order.deliveryFeeKobo > 0 ? [['Delivery', formatNaira(order.deliveryFeeKobo)] as [string, string]] : []),
    ...(deliveryFeePending(order) ? [['Delivery', 'To be confirmed'] as [string, string]] : []),
    ...(order.discountKobo > 0 ? [['Discount', `-${formatNaira(order.discountKobo)}`] as [string, string]] : []),
    ['Total', formatNaira(order.totalKobo)],
  ];
}

function fulfilmentText(order: LoadedOrder): string {
  if (order.fulfillmentType === 'DELIVERY') return 'We will deliver it to the address you gave us.';
  const where = order.pickupLocation ? ` from ${order.pickupLocation.name}` : '';
  const when = order.pickupSlot ? ` at ${formatBusiness(order.pickupSlot, 'h:mm a, EEEE d MMMM')}` : '';
  return `You can collect it${where}${when}.`;
}

async function emailCustomer(order: LoadedOrder, kind: string, subject: string, content: EmailContent) {
  if (!order.guestEmail) return 'SKIPPED' as const;
  const settings = await getDisplaySettings();
  const { text, html } = renderEmail({
    footer: 'This link is private to you. Anyone who has it can see this order.',
    ...content,
  });
  return sendEmail(
    { to: order.guestEmail, subject, text, html, replyTo: realOrNull(settings.supportEmail) ?? undefined },
    { kind, orderId: order.id },
  );
}

async function alertStaff(order: LoadedOrder, kind: string, subject: string, content: EmailContent) {
  const settings = await getDisplaySettings();
  const recipients = settings.orderAlertEmails
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
  const { text, html } = renderEmail({
    button: { label: 'Open the order', url: `${env.NEXT_PUBLIC_APP_URL}/admin/orders/${order.orderNumber}` },
    ...content,
  });
  await Promise.all(recipients.map((to) => sendEmail({ to, subject, text, html }, { kind, orderId: order.id })));
}

/** Payment verified: receipt to the customer, alert to the shop. */
export async function notifyOrderPaid(orderId: string): Promise<void> {
  await safely('order.paid', async () => {
    const order = await loadOrder(orderId);
    if (!order) return;
    await Promise.all([
      emailCustomer(order, 'order.paid', `Fadiva order ${order.orderNumber}: payment received`, {
        heading: 'We have your order',
        paragraphs: [
          `Hi ${order.customerName}, we've received your payment for order ${order.orderNumber}. ${fulfilmentText(order)}`,
        ],
        rows: orderRows(order),
        button: { label: 'Track your order', url: orderUrl(order.accessToken) },
      }),
      order.guestPhone
        ? sendSms(
            order.guestPhone,
            `Fadiva: payment received for order ${order.orderNumber} (${formatNaira(order.totalKobo)}). Track it: ${orderUrl(order.accessToken)}`,
            { kind: 'order.paid', orderId: order.id },
          )
        : null,
      alertStaff(order, 'staff.order_paid', `Paid order ${order.orderNumber} (${formatNaira(order.totalKobo)})`, {
        heading: `Order ${order.orderNumber} is paid`,
        paragraphs: [`${order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}, ready to prepare.`],
        rows: orderRows(order),
      }),
    ]);
  });
}

/** WhatsApp order placed: link to the customer, alert to the attendants. */
export async function notifyWhatsappOrderPlaced(orderId: string): Promise<void> {
  await safely('order.whatsapp_placed', async () => {
    const order = await loadOrder(orderId);
    if (!order) return;
    await Promise.all([
      emailCustomer(order, 'order.whatsapp_placed', `Fadiva order ${order.orderNumber}: waiting for confirmation`, {
        heading: 'We have your request',
        paragraphs: [
          `Hi ${order.customerName}, send us the WhatsApp message for order ${order.orderNumber} if you haven't yet. An attendant will confirm what's in stock and the final amount.`,
          'Please do not pay anything until your order is confirmed.',
        ],
        rows: orderRows(order).map(([l, v]) => [l === 'Total' ? 'Estimated total' : l, v]),
        button: { label: 'View your order', url: orderUrl(order.accessToken) },
      }),
      alertStaff(order, 'staff.whatsapp_order', `WhatsApp order ${order.orderNumber} needs confirming`, {
        heading: `WhatsApp order ${order.orderNumber}`,
        paragraphs: ['Check stock, agree the final amount with the customer, then confirm it in the dashboard.'],
        rows: orderRows(order),
      }),
    ]);
  });
}

/** Attendant confirmed a WhatsApp order: the customer can pay now. */
export async function notifyWhatsappOrderConfirmed(orderId: string): Promise<void> {
  await safely('order.whatsapp_confirmed', async () => {
    const order = await loadOrder(orderId);
    if (!order) return;
    await emailCustomer(order, 'order.whatsapp_confirmed', `Fadiva order ${order.orderNumber}: confirmed, ready to pay`, {
      heading: 'Your order is confirmed',
      paragraphs: [
        `Hi ${order.customerName}, everything below is available and set aside for you. The final amount is ${formatNaira(order.totalKobo)}.`,
      ],
      rows: orderRows(order),
      button: { label: 'Pay for your order', url: orderUrl(order.accessToken) },
    });
  });
}

const STATUS_MESSAGE: Partial<Record<OrderStatusName, string>> = {
  PREPARING: 'We are preparing your order now.',
  OUT_FOR_DELIVERY: 'Your order is on its way to you.',
  READY_FOR_PICKUP: 'Your order is ready to collect.',
  COMPLETED: 'Your order is complete. Thank you for shopping with us.',
  CANCELLED: 'Your order has been cancelled. If you already paid, we will be in touch about your refund.',
};

/** Staff moved an order. READY is internal, so customers aren't told about it. */
export async function notifyOrderStatus(orderId: string, status: OrderStatusName): Promise<void> {
  const message = STATUS_MESSAGE[status];
  if (!message) return;
  await safely('order.status', async () => {
    const order = await loadOrder(orderId);
    if (!order) return;
    const label = ORDER_STATUS_LABEL[status].toLowerCase();
    await Promise.all([
      emailCustomer(order, `order.${status.toLowerCase()}`, `Fadiva order ${order.orderNumber}: ${label}`, {
        heading: `Order ${label}`,
        paragraphs: [`Hi ${order.customerName}. ${message}`],
        button: { label: 'View your order', url: orderUrl(order.accessToken) },
      }),
      order.guestPhone && (status === 'OUT_FOR_DELIVERY' || status === 'READY_FOR_PICKUP')
        ? sendSms(order.guestPhone, `Fadiva order ${order.orderNumber}: ${message}`, {
            kind: `order.${status.toLowerCase()}`,
            orderId: order.id,
          })
        : null,
    ]);
  });
}

/**
 * Staff invite or access reset. Returns what happened so the admin screen can
 * say it plainly and offer the link to pass on by hand when email is not set up.
 */
export async function sendStaffAccessEmail(input: {
  email: string;
  link: string;
  purpose: 'invite' | 'reset';
  invitedBy: string;
}): Promise<NotificationStatus> {
  const invite = input.purpose === 'invite';
  const { text, html } = renderEmail({
    heading: invite ? 'Join the Fadiva team' : 'Set a new password',
    paragraphs: [
      invite
        ? `${input.invitedBy} has invited you to the Fadiva dashboard.`
        : `${input.invitedBy} has sent you a link to set a new password for the Fadiva dashboard.`,
      'The link works once and expires in 7 days. If you were not expecting this, ignore this email.',
    ],
    button: { label: invite ? 'Accept the invite' : 'Set a new password', url: input.link },
  });
  return sendEmail(
    { to: input.email, subject: invite ? 'Your Fadiva staff invite' : 'Set a new Fadiva password', text, html },
    { kind: `staff.${input.purpose}` },
  );
}

async function safely(what: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (err) {
    console.error(`[notify] ${what} failed`, err);
  }
}
