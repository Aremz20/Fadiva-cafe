import type { OrderFilters } from './orders';
import {
  parseChannel,
  parseFulfillment,
  parseOrderStatus,
  parsePage,
  parseProvider,
  parseRange,
  parseSearch,
  parseSection,
} from './params';

/** The orders page and its CSV export read the address bar the same way. */
export function orderFiltersFrom(get: (key: string) => string | null | undefined): OrderFilters {
  return {
    status: parseOrderStatus(get('status')),
    open: get('open') === '1',
    section: parseSection(get('section')),
    fulfillmentType: parseFulfillment(get('fulfillment')),
    paymentMethod: parseProvider(get('payment')),
    channel: parseChannel(get('channel')),
    attention: get('attention') === '1',
    q: parseSearch(get('q')),
    ...parseRange(get('from'), get('to')),
    page: parsePage(get('page')),
  };
}
