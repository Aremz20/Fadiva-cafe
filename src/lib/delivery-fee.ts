/**
 * True while a delivery order is waiting for an attendant to price its delivery.
 * Such an order carries no fee yet, so its total must be shown as "plus delivery".
 */
export function deliveryFeePending(order: { status: string; fulfillmentType: string; deliveryFeeKobo: number }): boolean {
  return order.status === 'PENDING_CONFIRMATION' && order.fulfillmentType === 'DELIVERY' && order.deliveryFeeKobo === 0;
}
