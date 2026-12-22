import { z } from 'zod';
import { toInternationalDigits } from './phone';

/**
 * Checkout payload validation — shared by the client form and the server
 * action. The server NEVER trusts client-supplied prices; it only accepts
 * product ids, quantities and chosen option-value ids, then re-prices from the
 * database. `expectedTotalKobo` is not a price: it lets the server notice that
 * the customer was looking at an out-of-date total and ask them to confirm.
 */

export const MAX_CART_LINES = 60;

export const cartItemInputSchema = z.object({
  productId: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(99),
  optionValueIds: z.array(z.string().min(1).max(64)).max(20).default([]),
});
export type CartItemInput = z.infer<typeof cartItemInputSchema>;

export const cartItemsSchema = z.array(cartItemInputSchema).max(MAX_CART_LINES);

export const checkoutMethodSchema = z.enum(['ONLINE', 'WHATSAPP']);
export type CheckoutMethod = z.infer<typeof checkoutMethodSchema>;

export const customerNameSchema = z.string().trim().min(2, 'Enter your full name').max(120);
export const emailSchema = z.string().trim().max(200).pipe(z.email('Enter a valid email address'));
export const phoneSchema = z
  .string()
  .trim()
  .max(24)
  .refine((v) => toInternationalDigits(v) != null, 'Enter a valid phone number, e.g. 0803 123 4567');

export const deliveryDetailsSchema = z.object({
  line1: z.string().trim().min(3, 'Enter the street address').max(160),
  line2: z.string().trim().max(160).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'Enter the city').max(80),
  area: z.string().trim().max(80).optional().or(z.literal('')),
  landmark: z.string().trim().max(120).optional().or(z.literal('')),
});

export const pickupDetailsSchema = z.object({
  pickupLocationId: z.string().min(1, 'Choose a pickup location').max(64),
  pickupSlot: z.iso.datetime({ message: 'Choose a pickup time' }),
});

export const checkoutSchema = z
  .object({
    items: z
      .array(cartItemInputSchema)
      .min(1, 'Your cart is empty')
      .max(MAX_CART_LINES, 'That is too many different items for one order'),
    method: checkoutMethodSchema.default('ONLINE'),
    expectedTotalKobo: z.number().int().min(0).optional(),
    customerName: customerNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    fulfillmentType: z.enum(['DELIVERY', 'PICKUP']),
    customerNote: z.string().trim().max(500, 'Keep the note under 500 characters').optional().or(z.literal('')),
    delivery: deliveryDetailsSchema.optional(),
    pickup: pickupDetailsSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === 'DELIVERY' && !data.delivery) {
      ctx.addIssue({ code: 'custom', path: ['delivery'], message: 'Enter a delivery address' });
    }
    if (data.fulfillmentType === 'PICKUP' && !data.pickup) {
      ctx.addIssue({ code: 'custom', path: ['pickup'], message: 'Choose where and when to collect' });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;
