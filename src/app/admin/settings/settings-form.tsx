'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/primitives';
import { saveSettings, type SettingsFormState } from './actions';

interface Props {
  settings: {
    businessName: string;
    tagline: string;
    supportEmail: string;
    supportPhone: string;
    addressText: string;
    packagingFeeKobo: number;
    deliveryFeeFlatKobo: number;
    deliveryEnabled: boolean;
    pickupEnabled: boolean;
    pricesSubjectToChangeNote: string;
  };
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save settings'}</Button>;
}

export function SettingsForm({ settings }: Props) {
  const [state, action] = useActionState<SettingsFormState, FormData>(saveSettings, {});

  return (
    <form action={action} className="max-w-2xl space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="businessName">Business name</Label>
          <Input id="businessName" name="businessName" defaultValue={settings.businessName} required />
        </div>
        <div>
          <Label htmlFor="tagline">Tagline</Label>
          <Input id="tagline" name="tagline" defaultValue={settings.tagline} />
        </div>
        <div>
          <Label htmlFor="supportEmail">Support email</Label>
          <Input id="supportEmail" name="supportEmail" type="email" defaultValue={settings.supportEmail} required />
        </div>
        <div>
          <Label htmlFor="supportPhone">Support phone</Label>
          <Input id="supportPhone" name="supportPhone" defaultValue={settings.supportPhone} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="addressText">Address</Label>
          <Textarea id="addressText" name="addressText" rows={2} defaultValue={settings.addressText} />
        </div>
      </div>

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Fees &amp; fulfilment</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="packagingFeeNaira">Packaging fee (₦) — food orders</Label>
            <Input
              id="packagingFeeNaira"
              name="packagingFeeNaira"
              type="number"
              min={0}
              step="0.01"
              defaultValue={settings.packagingFeeKobo / 100}
            />
          </div>
          <div>
            <Label htmlFor="deliveryFeeNaira">Flat delivery fee (₦)</Label>
            <Input
              id="deliveryFeeNaira"
              name="deliveryFeeNaira"
              type="number"
              min={0}
              step="0.01"
              defaultValue={settings.deliveryFeeFlatKobo / 100}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="deliveryEnabled" defaultChecked={settings.deliveryEnabled} className="accent-accent" />
            Offer delivery
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="pickupEnabled" defaultChecked={settings.pickupEnabled} className="accent-accent" />
            Offer pickup
          </label>
        </div>
      </fieldset>

      <div>
        <Label htmlFor="pricesSubjectToChangeNote">Checkout notice</Label>
        <Textarea
          id="pricesSubjectToChangeNote"
          name="pricesSubjectToChangeNote"
          rows={2}
          defaultValue={settings.pricesSubjectToChangeNote}
        />
      </div>

      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      {state.ok && <p className="text-sm text-success">Saved.</p>}
      <SubmitButton />
    </form>
  );
}
