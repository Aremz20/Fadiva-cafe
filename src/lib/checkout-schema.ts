import { z } from 'zod';

/**
 * Checkout payload validation — shared by the client form and the server
 * action. The server NEVER trusts client-supplied prices; it only accepts
 * product ids, quantities and chosen option-value ids, then re-prices from the
 * database.
 */

export const cartItemInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99),
  optionValueIds: z.array(z.string().min(1)).max(20).default([]),
});
export type CartItemInput = z.infer<typeof cartItemInputSchema>;

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+()\-\s]{7,20}$/, 'Enter a valid phone number');

export const deliveryDetailsSchema = z.object({
  line1: z.string().trim().min(3, 'Address is required').max(160),
  line2: z.string().trim().max(160).optional().or(z.literal('')),
  city: z.string().trim().min(2, 'City is required').max(80),
  area: z.string().trim().max(80).optional().or(z.literal('')),
  landmark: z.string().trim().max(120).optional().or(z.literal('')),
});

export const pickupDetailsSchema = z.object({
  pickupLocationId: z.string().min(1, 'Choose a pickup location'),
  pickupSlot: z.string().datetime({ message: 'Choose a pickup time' }),
});

export const checkoutSchema = z
  .object({
    items: z.array(cartItemInputSchema).min(1, 'Your cart is empty'),
    customerName: z.string().trim().min(2, 'Name is required').max(120),
    email: z.string().trim().email('Enter a valid email'),
    phone: phoneSchema,
    fulfillmentType: z.enum(['DELIVERY', 'PICKUP']),
    customerNote: z.string().trim().max(500).optional().or(z.literal('')),
    delivery: deliveryDetailsSchema.optional(),
    pickup: pickupDetailsSchema.optional(),
    saveAddress: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType === 'DELIVERY' && !data.delivery) {
      ctx.addIssue({ code: 'custom', path: ['delivery'], message: 'Delivery address is required' });
    }
    if (data.fulfillmentType === 'PICKUP' && !data.pickup) {
      ctx.addIssue({ code: 'custom', path: ['pickup'], message: 'Pickup details are required' });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;
