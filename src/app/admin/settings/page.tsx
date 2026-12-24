import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { fieldClass, PageHeader, Panel } from '@/components/admin/ui';
import { Input, Label, Textarea } from '@/components/ui/primitives';
import { env, isLivePayments } from '@/env';
import { requireAdmin } from '@/lib/auth-helpers';
import { cn } from '@/lib/cn';
import { prisma } from '@/lib/prisma';
import { isPlaceholder } from '@/lib/placeholder';
import { getEmailProvider, getSmsProvider } from '@/server/notifications';
import { configuredProviders, paymentsAreMocked } from '@/server/payments/registry';
import type { DAY_KEYS} from '@/server/pickup';
import { type OpeningHours } from '@/server/pickup';
import { getSettings } from '@/server/settings';
import { uploadsAvailable } from '@/server/storage';
import { savePickupLocation, saveSettings } from './actions';

export const dynamic = 'force-dynamic';

const DAYS: Record<(typeof DAY_KEYS)[number], string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default async function SettingsPage() {
  await requireAdmin('/admin/settings');
  const [s, locations] = await Promise.all([getSettings(), prisma.pickupLocation.findMany({ orderBy: { name: 'asc' } })]);

  const checks: { label: string; ok: boolean; text: string }[] = [
    {
      label: 'Online payment',
      ok: configuredProviders().length > 0 && !paymentsAreMocked,
      text: paymentsAreMocked
        ? 'Simulated on this computer. No real money.'
        : configuredProviders().length === 0
          ? 'Not connected. Customers cannot pay online.'
          : `${configuredProviders().map((p) => (p === 'OPAY' ? 'OPay' : 'Moniepoint')).join(' and ')}, ${isLivePayments ? 'taking real money' : 'in test mode (no real money)'}`,
    },
    {
      label: 'WhatsApp orders',
      ok: Boolean(env.WHATSAPP_ORDER_NUMBER) && s.whatsappCheckoutEnabled,
      text: env.WHATSAPP_ORDER_NUMBER
        ? `Sent to +${env.WHATSAPP_ORDER_NUMBER}${s.whatsappCheckoutEnabled ? '' : ' (paused below)'}`
        : 'Off until the WhatsApp Business number is set up',
    },
    { label: 'Customer emails', ok: getEmailProvider().delivers, text: getEmailProvider().delivers ? 'On' : 'Off. Customers get no emails.' },
    { label: 'Text messages', ok: getSmsProvider().delivers, text: getSmsProvider().delivers ? 'On' : 'Off (optional)' },
    { label: 'Photo uploads', ok: uploadsAvailable(), text: uploadsAvailable() ? 'On' : 'Off until image storage is set up' },
    { label: 'Scheduled checks', ok: Boolean(env.CRON_SECRET), text: env.CRON_SECRET ? 'On' : 'Off. Unpaid orders and missed payments are only checked when someone uses the site.' },
  ];
  const gaps = [
    isPlaceholder(s.supportPhone) && 'phone number',
    isPlaceholder(s.supportEmail) && 'support email',
    isPlaceholder(s.addressText) && 'address',
    isPlaceholder(s.openingHoursText) && 'opening hours',
    isPlaceholder(s.legalName) && 'registered business name',
  ].filter(Boolean);

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader title="Settings" />

      <Panel title="What's connected">
        <dl className="divide-y divide-border text-sm">
          {checks.map((c) => (
            <div key={c.label} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2 first:pt-0 last:pb-0">
              <dt className="font-medium">{c.label}</dt>
              <dd className={c.ok ? 'text-success' : 'text-warning'}>{c.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">These are set by your developer on the server, so nobody can switch on live payments from this screen.</p>
      </Panel>

      {gaps.length > 0 && (
        <p className="rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          Customers still see &ldquo;to be confirmed&rdquo; for your {gaps.join(', ')}. Fill these in below before you launch.
        </p>
      )}

      <Panel title="Business">
        <ActionForm action={saveSettings} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Text name="businessName" label="Business name" value={s.businessName} required />
            <Text name="tagline" label="Tagline" value={s.tagline} />
            <Text name="legalName" label="Registered name and RC number" value={s.legalName} hint="Shown in the terms and privacy policy" wide />
            <Text name="supportPhone" label="Phone number" value={s.supportPhone} hint="More than one? Separate them with commas" />
            <Text name="supportEmail" label="Support email" value={s.supportEmail} type="email" required />
            <Text name="addressText" label="Address" value={s.addressText} wide />
            <Text name="instagram" label="Instagram" value={s.instagram} hint="Your Instagram name, without the @. Separate two with a comma" wide />
            <Text name="openingHoursText" label="Opening hours" value={s.openingHoursText} hint="For example: Monday to Saturday, 8am to 8pm" wide />
            <Text name="orderAlertEmails" label="Email these people about new orders" value={s.orderAlertEmails} hint="Separate addresses with commas" wide />
          </div>

          <fieldset className="rounded-md border border-border p-4">
            <legend className="px-1 text-sm font-medium">Fees and delivery</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Text name="packagingFeeNaira" label="Packaging fee (₦), orders with food" value={String(s.packagingFeeKobo / 100)} type="number" />
              <Text name="deliveryFeeNaira" label="Delivery fee (₦)" value={String(s.deliveryFeeFlatKobo / 100)} type="number" hint="Only used when fees by location are off" />
              <Text name="deliveryEstimateText" label="Delivery time shown to customers" value={s.deliveryEstimateText} wide />
              <div className="sm:col-span-2">
                <Tick name="deliveryFeeByLocation" checked={s.deliveryFeeByLocation}>
                  Set delivery by location: staff agree it with the customer on WhatsApp
                </Tick>
              </div>
              <Tick name="deliveryEnabled" checked={s.deliveryEnabled}>Offer delivery</Tick>
              <Tick name="pickupEnabled" checked={s.pickupEnabled}>Offer pickup</Tick>
            </div>
          </fieldset>

          <fieldset className="rounded-md border border-border p-4">
            <legend className="px-1 text-sm font-medium">WhatsApp orders</legend>
            <Tick name="whatsappCheckoutEnabled" checked={s.whatsappCheckoutEnabled}>Let customers order on WhatsApp</Tick>
            <Tick name="manualPaymentsEnabled" checked={s.manualPaymentsEnabled}>
              Let administrators mark a WhatsApp order as paid by bank transfer
            </Tick>
            <p className="text-sm text-muted">
              When this is off, WhatsApp customers pay through their secure link and the provider confirms the money. When it is
              on, the check is a person looking at your bank account, so only turn it on if you trust that step.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Text name="bankName" label="Bank" value={s.bankName} />
              <Text name="bankAccountNumber" label="Account number" value={s.bankAccountNumber} hint="10 digits" />
              <Text name="bankAccountName" label="Account name" value={s.bankAccountName} hint="Exactly as the bank shows it" wide />
            </div>
            <p className="mt-2 text-sm text-muted">
              Customers see this account when they pay for a confirmed WhatsApp order, as long as the bank transfer box above
              is ticked. Check the number carefully: money sent to a wrong account is hard to get back.
            </p>
          </fieldset>

          <div>
            <Label htmlFor="pricesSubjectToChangeNote">Note at checkout</Label>
            <Textarea id="pricesSubjectToChangeNote" name="pricesSubjectToChangeNote" rows={2} maxLength={300} defaultValue={s.pricesSubjectToChangeNote} />
          </div>
          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
      </Panel>

      <div className="space-y-4">
        <h2 className="text-lg">Pickup locations</h2>
        {[...locations, null].map((l) => {
          const hours = (l?.openingHours ?? {}) as OpeningHours;
          return (
            <details key={l?.id ?? 'new'} className="rounded-lg border border-border bg-surface p-4">
              <summary className="cursor-pointer font-medium">
                {l ? l.name : 'Add a location'}
                {l && !l.isActive && <span className="ml-2 text-sm font-normal text-muted">(hidden)</span>}
                {l && isPlaceholder(l.line1) && <span className="ml-2 text-sm font-normal text-warning">placeholder address</span>}
              </summary>
              <ActionForm action={savePickupLocation} resetOnSuccess={!l} className="mt-4 space-y-4">
                {l && <input type="hidden" name="id" value={l.id} />}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Text id={`${l?.id}-name`} name="name" label="Name" value={l?.name ?? ''} required />
                  <Text id={`${l?.id}-phone`} name="phone" label="Phone (optional)" value={l?.phone ?? ''} />
                  <Text id={`${l?.id}-line1`} name="line1" label="Street address" value={l?.line1 ?? ''} required />
                  <Text id={`${l?.id}-line2`} name="line2" label="Building or floor (optional)" value={l?.line2 ?? ''} />
                  <Text id={`${l?.id}-city`} name="city" label="City" value={l?.city ?? ''} required />
                </div>
                <fieldset>
                  <legend className="text-sm font-medium">Pickup hours</legend>
                  <ul className="mt-2 divide-y divide-border">
                    {WEEK.map((day) => {
                      const h = hours[day];
                      return (
                        <li key={day} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                          <label className="flex min-h-10 w-32 items-center gap-2">
                            <input type="checkbox" name={`open:${day}`} defaultChecked={l ? Boolean(h) : day !== 'sun'} className="h-4 w-4 accent-accent" />
                            {DAYS[day]}
                          </label>
                          <input type="time" name={`from:${day}`} defaultValue={h?.open ?? '09:00'} aria-label={`${DAYS[day]} opens`} className={fieldClass} />
                          <span className="text-muted">to</span>
                          <input type="time" name={`to:${day}`} defaultValue={h?.close ?? '18:00'} aria-label={`${DAYS[day]} closes`} className={fieldClass} />
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Text id={`${l?.id}-slot`} name="slotIntervalMinutes" label="Minutes between pickup times" value={String(l?.slotIntervalMinutes ?? 30)} type="number" />
                  <Text id={`${l?.id}-lead`} name="leadTimeMinutes" label="Minutes of notice you need" value={String(l?.leadTimeMinutes ?? 45)} type="number" />
                </div>
                <Tick name="isActive" checked={l?.isActive ?? true}>Customers can choose this location</Tick>
                <SubmitButton>{l ? 'Save location' : 'Add location'}</SubmitButton>
              </ActionForm>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function Text({
  name,
  id = name,
  label,
  value,
  hint,
  type = 'text',
  required,
  wide,
}: {
  name: string;
  id?: string;
  label: string;
  value: string;
  hint?: string;
  type?: string;
  required?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={cn(wide && 'sm:col-span-2')}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        type={type}
        defaultValue={isPlaceholder(value) && type !== 'number' && !required ? '' : value}
        required={required}
        {...(type === 'number' ? { min: 0, step: name.endsWith('Naira') ? '0.01' : '1' } : {})}
      />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Tick({ name, checked, children }: { name: string; checked: boolean; children: React.ReactNode }) {
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="h-4 w-4 shrink-0 accent-accent" />
      {children}
    </label>
  );
}
