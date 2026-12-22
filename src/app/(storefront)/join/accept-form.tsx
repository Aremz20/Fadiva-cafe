'use client';

import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/primitives';
import { useFormAction } from '@/components/ui/use-form-action';
import { acceptInvite } from './actions';

export function AcceptInviteForm({ token, email }: { token: string; email: string }) {
  const { state, pending, formProps } = useFormAction(acceptInvite);
  return (
    <form {...formProps} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={email} readOnly className="opacity-70" />
      </div>
      <div>
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" required />
      </div>
      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          aria-describedby="password-hint"
        />
        <p id="password-hint" className="mt-1.5 text-sm text-muted">
          At least 10 characters.
        </p>
      </div>
      {state.message && (
        <p role="alert" className={`text-sm ${state.ok ? 'text-success' : 'text-danger'}`}>
          {state.message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Saving…' : 'Save and sign in'}
      </Button>
    </form>
  );
}
