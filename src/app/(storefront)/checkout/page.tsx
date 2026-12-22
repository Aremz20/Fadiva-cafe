import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutFlow } from '@/components/checkout/checkout-flow';
import { configuredProviders } from '@/server/payments/registry';
import { getActivePickupLocations, generatePickupSlots, type OpeningHours } from '@/server/pickup';
import { getSettings } from '@/server/settings';
import { whatsappAvailable } from '@/server/whatsapp';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };

export default async function CheckoutPage() {
  const [settings, locations] = await Promise.all([getSettings(), getActivePickupLocations()]);

  const canWhatsapp = whatsappAvailable(settings);

  const pickupLocations = locations.map((loc) => ({
    id: loc.id,
    name: loc.name,
    line1: loc.line1,
    line2: loc.line2,
    city: loc.city,
    slots: generatePickupSlots(loc.openingHours as OpeningHours, {
      leadTimeMinutes: loc.leadTimeMinutes,
      slotIntervalMinutes: loc.slotIntervalMinutes,
    }),
  }));

  return (
    <div className="container-page py-8 sm:py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl sm:text-3xl">Checkout</h1>
        <Link href="/cart" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">
          Back to cart
        </Link>
      </div>

      <div className="mt-5 sm:mt-8">
        <CheckoutFlow
          settings={{
            packagingFeeKobo: settings.packagingFeeKobo,
            deliveryFeeFlatKobo: settings.deliveryFeeFlatKobo,
            deliveryFeeByLocation: settings.deliveryFeeByLocation,
            // Someone has to quote the fee, so without WhatsApp there is no delivery.
            deliveryEnabled: settings.deliveryEnabled && (canWhatsapp || !settings.deliveryFeeByLocation),
            pickupEnabled: settings.pickupEnabled,
            deliveryEstimate: settings.deliveryEstimateText,
            pricesNote: settings.pricesSubjectToChangeNote,
            onlineAvailable: configuredProviders().length > 0,
            whatsappAvailable: canWhatsapp,
          }}
          pickupLocations={pickupLocations}
        />
      </div>
    </div>
  );
}
