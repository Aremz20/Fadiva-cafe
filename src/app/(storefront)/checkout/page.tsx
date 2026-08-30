import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutFlow } from '@/components/checkout/checkout-flow';
import { getActivePickupLocations, generatePickupSlots, type OpeningHours } from '@/server/pickup';
import { getSettings } from '@/server/settings';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const [settings, locations] = await Promise.all([getSettings(), getActivePickupLocations()]);

  const pickupLocations = locations.map((loc) => ({
    id: loc.id,
    name: loc.name,
    line1: loc.line1,
    line2: loc.line2,
    city: loc.city,
    slots: generatePickupSlots(loc.openingHours as OpeningHours, {
      leadTimeMinutes: loc.leadTimeMinutes,
      slotIntervalMinutes: loc.slotIntervalMinutes,
      days: 3,
    }),
  }));

  return (
    <div className="container-page py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl">Checkout</h1>
        <Link href="/cart" className="text-sm text-accent hover:underline">
          Back to cart
        </Link>
      </div>

      <div className="mt-8">
        <CheckoutFlow
          settings={{
            packagingFeeKobo: settings.packagingFeeKobo,
            deliveryFeeFlatKobo: settings.deliveryFeeFlatKobo,
            deliveryEnabled: settings.deliveryEnabled,
            pickupEnabled: settings.pickupEnabled,
            pricesNote: settings.pricesSubjectToChangeNote,
          }}
          pickupLocations={pickupLocations}
        />
      </div>
    </div>
  );
}
