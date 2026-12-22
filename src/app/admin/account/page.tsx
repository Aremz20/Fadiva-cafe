import { ActionForm, SubmitButton } from '@/components/admin/action-form';
import { PageHeader, Panel } from '@/components/admin/ui';
import { Input, Label } from '@/components/ui/primitives';
import { requireStaff } from '@/lib/auth-helpers';
import { changePassword } from './actions';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await requireStaff('/admin/account');
  return (
    <div className="max-w-md space-y-6">
      <PageHeader title="Your account" description={user.email ?? undefined} />
      <Panel title="Change your password">
        <ActionForm action={changePassword} className="space-y-4">
          <div>
            <Label htmlFor="currentPassword">Current password</Label>
            <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
          </div>
          <div>
            <Label htmlFor="newPassword">New password</Label>
            <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
            <p className="mt-1 text-xs text-muted">At least 10 characters.</p>
          </div>
          <div>
            <Label htmlFor="confirmPassword">New password again</Label>
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
          </div>
          <SubmitButton>Change password</SubmitButton>
          <p className="text-sm text-muted">You will be signed out everywhere and asked to sign in again.</p>
        </ActionForm>
      </Panel>
    </div>
  );
}
