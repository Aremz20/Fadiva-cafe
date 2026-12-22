'use server';

import { redirect } from 'next/navigation';
import { failed, text, type ActionState } from '@/lib/action-state';
import { findOrderToken } from '@/server/order-view';
import { limits } from '@/server/rate-limit';

/** Sent as a form post, so the email never lands in the address bar, history or logs. */
export async function trackOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const orderNumber = text(formData, 'order', 40);
  const email = text(formData, 'email', 200);
  if (!orderNumber || !email) return failed('Enter your order number and email.');
  if (!(await limits.track(orderNumber)).ok) {
    return failed('Too many tries. Please wait a few minutes, or use the link in your order email.');
  }
  const token = await findOrderToken(orderNumber, email);
  // The same answer whether the number or the email was wrong.
  if (!token) return failed("We couldn't find an order with that number and email. Check both and try again.");
  redirect(`/order/${token}`);
}
