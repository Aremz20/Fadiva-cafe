'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/primitives';
import { useFormAction } from '@/components/ui/use-form-action';
import { trackOrder } from './actions';

export function TrackForm() {
  const { state, pending, formProps } = useFormAction(trackOrder);
  return (
    <form {...formProps}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="order">Order number</Label>
          <Input id="order" name="order" placeholder="FDV-20260830-K7M3Q" autoCapitalize="characters" autoComplete="off" required />
        </div>
        <div>
          <Label htmlFor="email">Email used at checkout</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
      </div>
      {state.message && (
        <p role="alert" className="mt-4 rounded-card border border-danger/40 bg-danger/10 p-3 text-sm">
          {state.message}
        </p>
      )}
      <Button type="submit" className="mt-4 w-full sm:w-auto" disabled={pending}>
        {pending ? 'Looking…' : 'Find my order'}
      </Button>
    </form>
  );
}
