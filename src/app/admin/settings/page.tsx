import { format } from 'date-fns';
import { PageHeader } from '@/components/admin/ui';
import { requireAdmin } from '@/lib/auth-helpers';
import { env, isLivePayments } from '@/env';
import { prisma } from '@/lib/prisma';
import { getSettings } from '@/server/settings';
import { paymentsAreMocked } from '@/server/payments/registry';
import { SettingsForm } from './settings-form';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await getSettings();
  const pickups = await prisma.pickupLocation.findMany({ orderBy: { name: 'asc' } });

  return (
    <div className="space-y-8">
      <div>
        <PageHeader title="Settings" description="Business info, fees and fulfilment." />
        <SettingsForm settings={settings} />
      </div>

      <div>
        <h2 className="text-lg">Payment environment</h2>
        <div className="mt-2 max-w-xl rounded-lg border border-border bg-surface p-4 text-sm">
          <p>
            Active mode:{' '}
            <strong className={isLivePayments ? 'text-danger' : 'text-success'}>
              {isLivePayments ? 'LIVE' : 'SANDBOX'}
            </strong>
            {paymentsAreMocked && <span className="ml-2 text-warning">(simulated — PAYMENTS_MOCK=1)</span>}
          </p>
          <p className="mt-2 text-muted">
            This is controlled by the <code>PAYMENT_ENV</code> environment variable, not this screen —
            deliberately, so live credentials can never be switched on from the dashboard. See the
            README for the sandbox → live checklist.
          </p>
          <p className="mt-2 text-xs text-muted">
            OPay base: {isLivePayments ? env.OPAY_BASE_URL_LIVE : env.OPAY_BASE_URL_SANDBOX} · Monnify
            base: {isLivePayments ? env.MONNIFY_BASE_URL_LIVE : env.MONNIFY_BASE_URL_SANDBOX}
          </p>
        </div>
      </div>

      <div>
        <h2 className="text-lg">Pickup locations</h2>
        <div className="mt-2 space-y-2">
          {pickups.map((p) => (
            <div key={p.id} className="rounded-lg border border-border bg-surface p-4 text-sm">
              <div className="font-medium">{p.name}</div>
              <div className="text-muted">
                {p.line1}
                {p.line2 ? `, ${p.line2}` : ''}, {p.city}
              </div>
              <div className="mt-1 text-xs text-muted">
                Slot interval {p.slotIntervalMinutes}m · lead time {p.leadTimeMinutes}m ·{' '}
                {p.isActive ? 'active' : 'inactive'}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted">
            Editing pickup hours in the UI lands with the customer-account work; for now adjust
            <code> PickupLocation</code> directly or via a seed update.
          </p>
        </div>
      </div>

      <p className="text-xs text-muted">Settings last updated {format(new Date(), 'd MMM yyyy')}.</p>
    </div>
  );
}
