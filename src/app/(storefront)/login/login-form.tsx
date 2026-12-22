'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/primitives';
import { useFormAction } from '@/components/ui/use-form-action';
import { authenticate } from './actions';

export function LoginForm({ callbackUrl }: { callbackUrl?: string }) {
  const { state, pending, formProps } = useFormAction(authenticate);

  return (
    <form {...formProps} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ''} />
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
