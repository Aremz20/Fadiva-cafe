'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { placeOrder } from '@/app/(storefront)/checkout/actions';
import { Button } from '@/components/ui/button';
import { Card, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { lineTotalKobo, useCart, type CartLine } from '@/lib/cart-store';
import { calculateOrderTotal } from '@/lib/order-total';
import { formatNaira } from '@/lib/money';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';

interface PickupLocation {
  id: string;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  slots: { value: string; label: string }[];
}
interface CheckoutSettings {
  packagingFeeKobo: number;
  deliveryFeeFlatKobo: number;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  pricesNote: string;
}

type Step = 'review' | 'fulfillment' | 'details';
type Fulfillment = 'DELIVERY' | 'PICKUP';

export function CheckoutFlow({
  settings,
  pickupLocations,
}: {
  settings: CheckoutSettings;
  pickupLocations: PickupLocation[];
}) {
  const router = useRouter();
  const { lines, clear } = useCart();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [step, setStep] = useState<Step>('review');
  const [fulfillment, setFulfillment] = useState<Fulfillment>(
    settings.deliveryEnabled ? 'DELIVERY' : 'PICKUP',
  );

  const [delivery, setDelivery] = useState({ line1: '', line2: '', city: '', area: '', landmark: '' });
  const [pickupLocationId, setPickupLocationId] = useState(pickupLocations[0]?.id ?? '');
  const [pickupSlot, setPickupSlot] = useState(pickupLocations[0]?.slots[0]?.value ?? '');
  const [contact, setContact] = useState({ customerName: '', email: '', phone: '', customerNote: '' });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const breakdown = useMemo(() => {
    if (lines.length === 0) return null;
    return calculateOrderTotal({
      lines: lines.map((l) => ({
        section: l.section,
        unitPriceKobo: l.unitPriceKobo,
        quantity: l.quantity,
        optionsTotalKobo: l.optionsTotalKobo,
      })),
      fulfillment: fulfillment === 'DELIVERY' ? 'delivery' : 'pickup',
      packagingFeeKobo: settings.packagingFeeKobo,
      deliveryFeeKobo: settings.deliveryFeeFlatKobo,
    });
  }, [lines, fulfillment, settings]);

  if (!mounted) return <p className="py-16 text-center text-muted">Loading checkout…</p>;

  if (lines.length === 0) {
    return (
      <Card className="p-10 text-center">
        <p className="text-lg">Your cart is empty</p>
        <Link href="/" className="mt-4 inline-block text-accent hover:underline">
          Continue shopping
        </Link>
      </Card>
    );
  }

  const activeLocation = pickupLocations.find((l) => l.id === pickupLocationId);

  async function submit() {
    setError(null);
    setSubmitting(true);
    const result = await placeOrder({
      items: lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        optionValueIds: l.selectedOptions.map((o) => o.valueId),
      })),
      customerName: contact.customerName,
      email: contact.email,
      phone: contact.phone,
      customerNote: contact.customerNote,
      fulfillmentType: fulfillment,
      delivery: fulfillment === 'DELIVERY' ? delivery : undefined,
      pickup:
        fulfillment === 'PICKUP' ? { pickupLocationId, pickupSlot } : undefined,
    });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }
    clear();
    router.push(`/checkout/payment/${result.orderNumber}`);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Stepper step={step} />

        {step === 'review' && (
          <Card className="p-5">
            <h2 className="text-xl">Review your items</h2>
            <div className="mt-4 space-y-4">
              {SECTION_SLUGS.filter((s) => lines.some((l) => l.section === s)).map((s) => (
                <div key={s}>
                  <p className="eyebrow normal-case">{SECTION_META[s].label}</p>
                  <ul className="mt-2 divide-y divide-border">
                    {lines
                      .filter((l) => l.section === s)
                      .map((l) => (
                        <LineRow key={l.key} line={l} />
                      ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end">
              <Button onClick={() => setStep('fulfillment')}>Continue</Button>
            </div>
          </Card>
        )}

        {step === 'fulfillment' && (
          <Card className="p-5">
            <h2 className="text-xl">How would you like to receive it?</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <MethodTile
                active={fulfillment === 'DELIVERY'}
                disabled={!settings.deliveryEnabled}
                title="Delivery"
                subtitle={`Flat ${formatNaira(settings.deliveryFeeFlatKobo, { decimals: false })} · 45–90 min`}
                onClick={() => setFulfillment('DELIVERY')}
              />
              <MethodTile
                active={fulfillment === 'PICKUP'}
                disabled={!settings.pickupEnabled}
                title="Pickup"
                subtitle="No fee · choose a time slot"
                onClick={() => setFulfillment('PICKUP')}
              />
            </div>

            {fulfillment === 'DELIVERY' ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="line1">Street address</Label>
                  <Input id="line1" value={delivery.line1} onChange={(e) => setDelivery({ ...delivery, line1: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="line2">Apartment / floor (optional)</Label>
                  <Input id="line2" value={delivery.line2} onChange={(e) => setDelivery({ ...delivery, line2: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input id="city" value={delivery.city} onChange={(e) => setDelivery({ ...delivery, city: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="area">Area (optional)</Label>
                  <Input id="area" value={delivery.area} onChange={(e) => setDelivery({ ...delivery, area: e.target.value })} />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="landmark">Landmark (optional)</Label>
                  <Input id="landmark" value={delivery.landmark} onChange={(e) => setDelivery({ ...delivery, landmark: e.target.value })} />
                </div>
                <p className="sm:col-span-2 text-xs text-muted">
                  Estimated delivery: 45–90 minutes within opening hours after payment is confirmed.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <div>
                  <Label htmlFor="loc">Pickup location</Label>
                  <Select
                    id="loc"
                    value={pickupLocationId}
                    onChange={(e) => {
                      setPickupLocationId(e.target.value);
                      const loc = pickupLocations.find((l) => l.id === e.target.value);
                      setPickupSlot(loc?.slots[0]?.value ?? '');
                    }}
                  >
                    {pickupLocations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} — {l.line1}, {l.city}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="slot">Pickup time</Label>
                  <Select id="slot" value={pickupSlot} onChange={(e) => setPickupSlot(e.target.value)}>
                    {activeLocation?.slots.length ? (
                      activeLocation.slots.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))
                    ) : (
                      <option value="">No slots available</option>
                    )}
                  </Select>
                </div>
                {activeLocation && (
                  <p className="text-xs text-muted">
                    Collect from {activeLocation.name}, {activeLocation.line1}
                    {activeLocation.line2 ? `, ${activeLocation.line2}` : ''}, {activeLocation.city}.
                  </p>
                )}
              </div>
            )}

            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={() => setStep('review')}>Back</Button>
              <Button onClick={() => setStep('details')} disabled={!fulfillmentValid()}>Continue</Button>
            </div>
          </Card>
        )}

        {step === 'details' && (
          <Card className="p-5">
            <h2 className="text-xl">Your details</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={contact.customerName} onChange={(e) => setContact({ ...contact, customerName: e.target.value })} autoComplete="name" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} autoComplete="email" />
              </div>
              <div>
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" inputMode="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} autoComplete="tel" placeholder="+234…" />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="note">Order note (optional)</Label>
                <Textarea id="note" rows={2} value={contact.customerNote} onChange={(e) => setContact({ ...contact, customerNote: e.target.value })} />
              </div>
            </div>

            {error && (
              <p className="mt-4 rounded-card border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                {error}
              </p>
            )}

            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={() => setStep('fulfillment')}>Back</Button>
              <Button onClick={submit} disabled={submitting || !detailsValid()}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {submitting ? 'Placing order…' : 'Place order & pay'}
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted">
              Next you&apos;ll choose OPay or Moniepoint to pay. {settings.pricesNote}
            </p>
          </Card>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="p-5">
          <h2 className="text-lg">Summary</h2>
          {breakdown && (
            <dl className="mt-4 space-y-2 text-sm">
              {SECTION_SLUGS.filter((s) => breakdown.sectionSubtotalsKobo[s] > 0).map((s) => (
                <Row key={s} label={`${SECTION_META[s].label} subtotal`} value={breakdown.sectionSubtotalsKobo[s]} muted />
              ))}
              <Row label="Subtotal" value={breakdown.subtotalKobo} className="border-t border-border pt-2" />
              {breakdown.containsFoodItems && <Row label="Packaging fee" value={breakdown.packagingFeeKobo} muted />}
              {fulfillment === 'DELIVERY' && <Row label="Delivery fee" value={breakdown.deliveryFeeKobo} muted />}
              <Row label="Total" value={breakdown.totalKobo} className="border-t border-border pt-2 text-base font-semibold" />
            </dl>
          )}
          <p className="mt-3 text-xs text-muted">{settings.pricesNote}</p>
        </Card>
      </aside>
    </div>
  );

  function fulfillmentValid(): boolean {
    if (fulfillment === 'DELIVERY') return delivery.line1.trim().length > 2 && delivery.city.trim().length > 1;
    return Boolean(pickupLocationId && pickupSlot);
  }
  function detailsValid(): boolean {
    return (
      contact.customerName.trim().length > 1 &&
      /^\S+@\S+\.\S+$/.test(contact.email) &&
      /^[0-9+()\-\s]{7,20}$/.test(contact.phone)
    );
  }
}

function Stepper({ step }: { step: Step }) {
  const steps: { id: Step; label: string }[] = [
    { id: 'review', label: 'Review' },
    { id: 'fulfillment', label: 'Delivery / Pickup' },
    { id: 'details', label: 'Details' },
  ];
  const currentIndex = steps.findIndex((s) => s.id === step);
  return (
    <ol className="flex items-center gap-2 text-xs">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border ${
              i < currentIndex
                ? 'border-accent bg-accent text-accent-fg'
                : i === currentIndex
                  ? 'border-accent text-accent'
                  : 'border-border text-muted'
            }`}
          >
            {i < currentIndex ? <Check className="h-3.5 w-3.5" /> : i + 1}
          </span>
          <span className={i === currentIndex ? 'text-foreground' : 'text-muted'}>{s.label}</span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-5 bg-border" />}
        </li>
      ))}
    </ol>
  );
}

function LineRow({ line }: { line: CartLine }) {
  return (
    <li className="flex justify-between py-2 text-sm">
      <span>
        {line.quantity} × {line.name}
        {line.selectedOptions.length > 0 && (
          <span className="block text-xs text-muted">
            {line.selectedOptions.map((o) => o.valueLabel).join(', ')}
          </span>
        )}
      </span>
      <span className="tabular-nums">{formatNaira(lineTotalKobo(line))}</span>
    </li>
  );
}

function MethodTile({
  active,
  disabled,
  title,
  subtitle,
  onClick,
}: {
  active: boolean;
  disabled?: boolean;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-card border p-4 text-left transition-colors disabled:opacity-40 ${
        active ? 'border-accent bg-accent/10' : 'border-border hover:border-accent/50'
      }`}
    >
      <span className="font-medium">{title}</span>
      <span className="mt-1 block text-xs text-muted">{subtitle}</span>
    </button>
  );
}

function Row({
  label,
  value,
  muted,
  className,
}: {
  label: string;
  value: number;
  muted?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex justify-between ${muted ? 'text-muted' : ''} ${className ?? ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatNaira(value)}</dd>
    </div>
  );
}
