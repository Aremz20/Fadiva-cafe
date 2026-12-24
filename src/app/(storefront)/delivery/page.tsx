import type { Metadata } from 'next';
import Link from 'next/link';
import { OwnerToConfirm, PolicyPage } from '@/components/site/policy';
import { formatNaira } from '@/lib/money';
import { isPlaceholder, realOrNull } from '@/lib/placeholder';
import { getActivePickupLocations } from '@/server/pickup';
import { getDisplaySettings } from '@/server/settings';

export const metadata: Metadata = {
  title: 'Delivery and pickup',
  description: 'Delivery fees and times, and how to collect your Fadiva order.',
};

export default async function DeliveryPage() {
  const [s, locations] = await Promise.all([getDisplaySettings(), getActivePickupLocations().catch(() => [])]);
  const real = locations.filter((l) => !isPlaceholder(l.line1));
  const hours = realOrNull(s.openingHoursText);

  return (
    <PolicyPage title="Delivery and pickup" intro="Choose either one at checkout, whatever mix of items you order.">
      <h2>Delivery</h2>
      {s.deliveryEnabled ? (
        <>
          <p>
            {s.deliveryFeeByLocation ? (
              <>
                The delivery fee depends on where you are. Send your order on WhatsApp and an attendant will tell you the
                fee for your address. You only pay once you have the full amount.
              </>
            ) : (
              <>
                Delivery costs a flat {formatNaira(s.deliveryFeeFlatKobo, { decimals: false })} per order. For WhatsApp
                orders, the attendant confirms the fee with you.
              </>
            )}
          </p>
          {s.deliveryEstimateText && <p>{s.deliveryEstimateText}</p>}
          <p>
            Not sure if we deliver to you? <Link href="/contact">Message us</Link> with your area before you order.
          </p>
          <p>
            Please keep your phone on. If we cannot reach you or find the address, we will contact you on the number you
            gave us.
          </p>
        </>
      ) : (
        <p>Delivery is switched off at the moment. You can still order for pickup.</p>
      )}

      <h2>Pickup</h2>
      {s.pickupEnabled ? (
        <>
          <p>Pickup is free. Choose a time at checkout and bring your order number with you.</p>
          {real.length > 0 ? (
            <ul>
              {real.map((l) => (
                <li key={l.id}>
                  <strong>{l.name}</strong>: {[l.line1, l.line2, l.city].filter(Boolean).join(', ')}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              <OwnerToConfirm>pickup address</OwnerToConfirm>
            </p>
          )}
        </>
      ) : (
        <p>Pickup is switched off at the moment.</p>
      )}

      <h2>Opening hours</h2>
      <p>{hours ?? <OwnerToConfirm>opening hours</OwnerToConfirm>}</p>

      <h2>Packaging</h2>
      <p>
        Orders with café, bakery or restaurant food have one packaging fee of{' '}
        {formatNaira(s.packagingFeeKobo, { decimals: false })}, however many dishes you order. Supermarket-only orders have
        none.
      </p>
      <p>
        Follow your order any time on the <Link href="/track">tracking page</Link>.
      </p>
    </PolicyPage>
  );
}
