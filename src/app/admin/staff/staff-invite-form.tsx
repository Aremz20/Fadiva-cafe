'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/primitives';
import { inviteStaff, type InviteState } from './actions';

function SubmitButton() {
  const { pending } = useFormStatus();
  return <Button type="submit" size="sm" disabled={pending}>{pending ? 'Creating…' : 'Create invite'}</Button>;
}

export function StaffInviteForm() {
  const [state, action] = useActionState<InviteState, FormData>(inviteStaff, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <Input name="email" type="email" placeholder="teammate@email.com" className="h-9 w-56" required />
      <select name="role" className="h-9 rounded-md border border-border bg-surface px-2 text-sm">
        <option value="STAFF">Staff</option>
        <option value="ADMIN">Admin</option>
      </select>
      <Input name="sections" placeholder="SUPERMARKET,CAFE (staff only)" className="h-9 w-56" />
      <SubmitButton />
      {state.error && <p className="w-full text-sm text-danger">{state.error}</p>}
      {state.ok && state.link && (
        <p className="w-full text-sm text-success">
          Invite link (share securely): <code className="break-all">{state.link}</code>
        </p>
      )}
    </form>
  );
}
