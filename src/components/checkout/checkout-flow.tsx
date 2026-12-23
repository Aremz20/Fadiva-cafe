'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, Loader2, MessageCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { placeOrder } from '@/app/(storefront)/checkout/actions';
import { CartNotices } from '@/components/cart/cart-notices';
import { useCartRefresh } from '@/components/cart/use-cart-refresh';
import { Button } from '@/components/ui/button';
import { Card, FieldError, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { lineTotalKobo, toCartItems, useCart, type CartLine } from '@/lib/cart-store';
import {
  customerNameSchema,
  deliveryDetailsSchema,
  emailSchema,
  phoneSchema,
  type CheckoutMethod,
} from '@/lib/checkout-schema';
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
  deliveryFeeByLocation: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  deliveryEstimate: string;
  pricesNote: string;
  onlineAvailable: boolean;
  whatsappAvailable: boolean;
}

type Step = 'review' | 'fulfillment' | 'details';
type Fulfillment = 'DELIVERY' | 'PICKUP';
type Errors = Partial<Record<string, string>>;

const STEPS: { id: Step; label: string }[] = [
  { id: 'review', label: 'Review' },
  { id: 'fulfillment', label: 'Delivery or pickup' },
  { id: 'details', label: 'Your details' },
];

export function CheckoutFlow({
  settings,
  pickupLocations,
}: {
  settings: CheckoutSettings;
  pickupLocations: PickupLocation[];
}) {
  const router = useRouter();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const { ready, notices, refresh, dismiss } = useCartRefresh();

  const [step, setStep] = useState<Step>('review');
  const [fulfillment, setFulfillment] = useState<Fulfillment>(settings.deliveryEnabled ? 'DELIVERY' : 'PICKUP');
  const [delivery, setDelivery] = useState({ line1: '', line2: '', city: '', area: '', landmark: '' });
  const [pickupLocationId, setPickupLocationId] = useState(pickupLocations[0]?.id ?? '');
  const [pickupSlot, setPickupSlot] = useState(pickupLocations[0]?.slots[0]?.value ?? '');
  const [contact, setContact] = useState({ customerName: '', email: '', phone: '', customerNote: '' });

  const [submitting, setSubmitting] = useState<CheckoutMethod | null>(null);
  const [placed, setPlaced] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);

  const top = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'start' });
  }, [step]);

  const breakdown = useMemo(() => {
    if (lines.length === 0) return null;
    return calculateOrderTotal({
      lines,
      fulfillment: fulfillment === 'DELIVERY' ? 'delivery' : 'pickup',
      packagingFeeKobo: settings.packagingFeeKobo,
      deliveryFeeKobo: settings.deliveryFeeByLocation ? 0 : settings.deliveryFeeFlatKobo,
    });
  }, [lines, fulfillment, settings]);

  if (!ready) return <p className="py-16 text-center text-muted">Loading checkout…</p>;

  if (placed) {
    return (
      <Card className="flex items-center justify-center gap-3 p-10" role="status">
        <Loader2 className="h-5 w-5 animate-spin text-accent" aria-hidden="true" /> Opening your order…
      </Card>
    );
  }

  if (lines.length === 0 || !breakdown) {
    return (
      <Card className="p-10 text-center">
        <CartNotices notices={notices} onDismiss={dismiss} />
        <p className="mt-2 text-lg">Your cart is empty</p>
        <Link href="/" className="mt-3 inline-flex min-h-11 items-center text-accent hover:underline">
          Continue shopping
        </Link>
      </Card>
    );
  }

  // An attendant prices the delivery, so there is no final amount to pay online yet.
  const feePending = fulfillment === 'DELIVERY' && settings.deliveryFeeByLocation;
  const canPayOnline = settings.onlineAvailable && !feePending;
  const activeLocation = pickupLocations.find((l) => l.id === pickupLocationId);

  function checkFulfillment(): Errors {
    if (fulfillment === 'PICKUP') {
      return pickupLocationId && pickupSlot ? {} : { pickup: 'Choose where and when to collect' };
    }
    const result = deliveryDetailsSchema.safeParse(delivery);
    return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
  }

  function checkContact(): Errors {
    const found: Errors = {};
    const checks = [
      ['customerName', customerNameSchema.safeParse(contact.customerName)],
      ['email', emailSchema.safeParse(contact.email)],
      ['phone', phoneSchema.safeParse(contact.phone)],
    ] as const;
    for (const [field, result] of checks) if (!result.success) found[field] = result.error.issues[0]?.message;
    return found;
  }

  /** Show the errors and put the cursor in the first field that needs fixing. */
  function accept(found: Errors): boolean {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
    return !first;
  }

  async function submit(method: CheckoutMethod) {
    if (submitting || !accept(checkContact())) return;
    setProblem(null);
    setSubmitting(method);
    try {
      const result = await placeOrder({
        items: toCartItems(lines),
        method,
        expectedTotalKobo: breakdown!.totalKobo,
        ...contact,
        fulfillmentType: fulfillment,
        delivery: fulfillment === 'DELIVERY' ? delivery : undefined,
        pickup: fulfillment === 'PICKUP' ? { pickupLocationId, pickupSlot } : undefined,
      });
      if (result.ok) {
        setPlaced(true);
        clear();
        router.push(result.orderPath);
        return;
      }
      setProblem(result.error);
      if (result.code) {
        await refresh(); // bring the cart in line, then let the customer look it over
        router.refresh(); // fees may be what changed
      }
      if (result.field?.startsWith('pickup') || result.field?.startsWith('delivery')) setStep('fulfillment');
    } catch {
      setProblem('Your connection dropped before we could save the order. Please try again.');
    }
    setSubmitting(null);
  }

  const field = (name: keyof typeof contact) => ({
    id: name,
    value: contact[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setContact({ ...contact, [name]: e.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: undefined });
    },
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  });
  const address = (name: keyof typeof delivery) => ({
    id: name,
    value: delivery[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setDelivery({ ...delivery, [name]: e.target.value });
      if (errors[name]) setErrors({ ...errors, [name]: undefined });
    },
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-8">
      <div ref={top} tabIndex={-1} className="scroll-mt-24 space-y-5 outline-none focus-visible:ring-0">
        <Stepper step={step} />
        <CartNotices notices={notices} onDismiss={dismiss} />
        {problem && (
          <p role="alert" className="rounded-card border border-danger/40 bg-danger/10 p-4 text-sm">
            {problem}
          </p>
        )}

        {step === 'review' && (
          <Card className="p-4 sm:p-5">
            <h2 className="text-lg sm:text-xl">Review your items</h2>
            <div className="mt-4 space-y-4">
              {SECTION_SLUGS.filter((s) => lines.some((l) => l.section === s)).map((s) => (
                <div key={s}>
                  <h3 className="text-base text-accent">{SECTION_META[s].label}</h3>
                  <ul className="mt-1 divide-y divide-border">
                    {lines.filter((l) => l.section === s).map((l) => <LineRow key={l.key} line={l} />)}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between gap-3">
              <Link href="/cart" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">
                Change items
              </Link>
              <Button onClick={() => setStep('fulfillment')}>Continue</Button>
            </div>
          </Card>
        )}

        {step === 'fulfillment' && (
          <Card className="p-4 sm:p-5">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (accept(checkFulfillment())) setStep('details');
              }}
            >
              <h2 className="text-lg sm:text-xl">How would you like to get it?</h2>
              <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="Delivery or pickup">
                <MethodTile
                  active={fulfillment === 'DELIVERY'}
                  disabled={!settings.deliveryEnabled}
                  title="Delivery"
                  subtitle={
                    !settings.deliveryEnabled
                      ? 'Not available'
                      : settings.deliveryFeeByLocation
                        ? 'Fee depends on your location'
                        : formatNaira(settings.deliveryFeeFlatKobo, { decimals: false })
                  }
                  onClick={() => setFulfillment('DELIVERY')}
                />
                <MethodTile
                  active={fulfillment === 'PICKUP'}
                  disabled={!settings.pickupEnabled || pickupLocations.length === 0}
                  title="Pickup"
                  subtitle={settings.pickupEnabled && pickupLocations.length > 0 ? 'Free' : 'Not available'}
                  onClick={() => setFulfillment('PICKUP')}
                />
              </div>

              {fulfillment === 'DELIVERY' ? (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label htmlFor="line1">Street address</Label>
                    <Input {...address('line1')} autoComplete="address-line1" />
                    <FieldError id="line1-error">{errors.line1}</FieldError>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="line2">Apartment or floor (optional)</Label>
                    <Input {...address('line2')} autoComplete="address-line2" />
                  </div>
                  <div>
                    <Label htmlFor="city">City</Label>
                    <Input {...address('city')} autoComplete="address-level2" />
                    <FieldError id="city-error">{errors.city}</FieldError>
                  </div>
                  <div>
                    <Label htmlFor="area">Area (optional)</Label>
                    <Input {...address('area')} />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="landmark">Nearest landmark (optional)</Label>
                    <Input {...address('landmark')} />
                  </div>
                  {feePending && (
                    <p className="text-sm sm:col-span-2">
                      The delivery fee depends on your location. We&apos;ll confirm it on WhatsApp before you pay.
                    </p>
                  )}
                  {settings.deliveryEstimate && (
                    <p className="text-sm text-muted sm:col-span-2">{settings.deliveryEstimate}</p>
                  )}
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <div>
                    <Label htmlFor="pickupLocation">Pickup location</Label>
                    <Select
                      id="pickupLocation"
                      value={pickupLocationId}
                      onChange={(e) => {
                        setPickupLocationId(e.target.value);
                        setPickupSlot(pickupLocations.find((l) => l.id === e.target.value)?.slots[0]?.value ?? '');
                      }}
                    >
                      {pickupLocations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}, {l.city}
                        </option>
                      ))}
                    </Select>
                    {activeLocation && (
                      <p className="mt-1.5 text-sm text-muted">
                        {[activeLocation.line1, activeLocation.line2, activeLocation.city].filter(Boolean).join(', ')}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="pickup">Pickup time</Label>
                    <Select id="pickup" value={pickupSlot} onChange={(e) => setPickupSlot(e.target.value)}>
                      {activeLocation?.slots.length ? (
                        activeLocation.slots.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))
                      ) : (
                        <option value="">No times available</option>
                      )}
                    </Select>
                    <FieldError id="pickup-error">{errors.pickup}</FieldError>
                  </div>
                </div>
              )}

              <div className="mt-6 flex justify-between gap-3">
                <Button variant="ghost" onClick={() => setStep('review')}>Back</Button>
                <Button type="submit">Continue</Button>
              </div>
            </form>
          </Card>
        )}

        {step === 'details' && (
          <Card className="p-4 sm:p-5">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submit(canPayOnline ? 'ONLINE' : 'WHATSAPP');
              }}
            >
              <h2 className="text-lg sm:text-xl">Your details</h2>
              <p className="mt-1 text-sm text-muted">No account needed. We use these to reach you about this order.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="customerName">Full name</Label>
                  <Input {...field('customerName')} autoComplete="name" />
                  <FieldError id="customerName-error">{errors.customerName}</FieldError>
                </div>
                <div>
                  <Label htmlFor="phone">Phone number</Label>
                  <Input {...field('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" />
                  <FieldError id="phone-error">{errors.phone}</FieldError>
                </div>
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input {...field('email')} type="email" autoComplete="email" />
                  <FieldError id="email-error">{errors.email}</FieldError>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="customerNote">Note for us (optional)</Label>
                  <Textarea {...field('customerNote')} rows={2} maxLength={500} />
                </div>
              </div>

              <div className="mt-6 rounded-card border border-border p-4 lg:hidden">
                <SummaryRows breakdown={breakdown} delivery={fulfillment === 'DELIVERY'} feePending={feePending} />
              </div>

              <div className="mt-6 space-y-3">
                {canPayOnline && (
                  <Button type="submit" size="lg" className="w-full" disabled={submitting !== null}>
                    {submitting === 'ONLINE' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {submitting === 'ONLINE' ? 'Saving your order…' : `Pay ${formatNaira(breakdown.totalKobo)} online`}
                  </Button>
                )}
                {settings.whatsappAvailable && (
                  <>
                    <Button
                      type={canPayOnline ? 'button' : 'submit'}
                      variant="outline"
                      size="lg"
                      className="w-full"
                      disabled={submitting !== null}
                      onClick={canPayOnline ? () => void submit('WHATSAPP') : undefined}
                    >
                      {submitting === 'WHATSAPP' ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <MessageCircle className="h-5 w-5" aria-hidden="true" />
                      )}
                      {submitting === 'WHATSAPP' ? 'Saving your order…' : 'Order on WhatsApp'}
                    </Button>
                    <p className="text-sm text-muted">
                      {feePending
                        ? "On WhatsApp, an attendant confirms what's in stock, your delivery fee and the final amount before you pay."
                        : "On WhatsApp, an attendant confirms what's in stock and the final amount before you pay."}
                    </p>
                  </>
                )}
                {!settings.onlineAvailable && !settings.whatsappAvailable && (
                  <p role="alert" className="rounded-card border border-danger/40 bg-danger/10 p-3 text-sm">
                    We can&apos;t take orders online right now. Please try again later.
                  </p>
                )}
                <Button variant="ghost" onClick={() => setStep('fulfillment')} disabled={submitting !== null}>
                  Back
                </Button>
              </div>
              <p className="mt-4 text-xs text-muted">
                By ordering you agree to our{' '}
                <Link href="/terms" className="underline hover:text-foreground">terms</Link> and{' '}
                <Link href="/refunds" className="underline hover:text-foreground">refund policy</Link>. Our{' '}
                <Link href="/privacy" className="underline hover:text-foreground">privacy policy</Link> explains how we use
                your details.
              </p>
            </form>
          </Card>
        )}
      </div>

      <aside className={`${step === 'details' ? 'hidden lg:block' : ''} lg:sticky lg:top-24 lg:self-start`}>
        <Card className="p-4 sm:p-5">
          <h2 className="text-lg">Summary</h2>
          <div className="mt-4">
            <SummaryRows breakdown={breakdown} delivery={fulfillment === 'DELIVERY'} feePending={feePending} />
          </div>
          <p className="mt-3 text-xs text-muted">{settings.pricesNote}</p>
        </Card>
      </aside>
    </div>
  );
}

function SummaryRows({
  breakdown,
  delivery,
  feePending,
}: {
  breakdown: ReturnType<typeof calculateOrderTotal>;
  delivery: boolean;
  feePending: boolean;
}) {
  return (
    <dl className="space-y-2 text-sm">
      {SECTION_SLUGS.filter((s) => breakdown.sectionSubtotalsKobo[s] > 0).map((s) => (
        <Row key={s} label={SECTION_META[s].label} value={breakdown.sectionSubtotalsKobo[s]} muted />
      ))}
      {breakdown.containsFoodItems && <Row label="Packaging fee" value={breakdown.packagingFeeKobo} muted />}
      {delivery && !feePending && <Row label="Delivery fee" value={breakdown.deliveryFeeKobo} muted />}
      {feePending && (
        <div className="flex justify-between gap-4 text-muted">
          <dt>Delivery fee</dt>
          <dd>Confirmed on WhatsApp</dd>
        </div>
      )}
      <Row label={feePending ? 'Total before delivery' : 'Total'} value={breakdown.totalKobo} className="border-t border-border pt-2 text-base font-semibold" />
    </dl>
  );
}

function Stepper({ step }: { step: Step }) {
  const current = STEPS.findIndex((s) => s.id === step);
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label="Checkout steps">
      {STEPS.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2" aria-current={i === current ? 'step' : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs ${
              i < current
                ? 'border-accent bg-accent text-accent-fg'
                : i === current
                  ? 'border-accent text-accent'
                  : 'border-border text-muted'
            }`}
          >
            {i < current ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
          </span>
          {/* On a phone only the current step is spelled out. */}
          <span className={i === current ? '' : 'sr-only text-muted sm:not-sr-only'}>{s.label}</span>
          {i < STEPS.length - 1 && <span className="mx-1 h-px w-4 bg-border sm:w-6" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

function LineRow({ line }: { line: CartLine }) {
  return (
    <li className="flex justify-between gap-4 py-2 text-sm">
      <span>
        {line.quantity} × {line.name}
        {line.selectedOptions.length > 0 && (
          <span className="block text-muted">{line.selectedOptions.map((o) => o.valueLabel).join(', ')}</span>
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
      aria-pressed={active}
      className={`rounded-card border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? 'border-accent bg-accent/10' : 'border-border hover:border-accent/50'
      }`}
    >
      <span className="font-medium">{title}</span>
      <span className="mt-1 block text-sm text-muted">{subtitle}</span>
    </button>
  );
}

function Row({ label, value, muted, className }: { label: string; value: number; muted?: boolean; className?: string }) {
  return (
    <div className={`flex justify-between gap-4 ${muted ? 'text-muted' : ''} ${className ?? ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatNaira(value)}</dd>
    </div>
  );
}
