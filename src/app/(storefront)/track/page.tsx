import type { Metadata } from 'next';
import { Card } from '@/components/ui/primitives';
import { TrackForm } from './track-form';

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'Check the progress of a Fadiva order with your order number and email.',
};

export default function TrackOrderPage() {
  return (
    <div className="container-page py-10 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl sm:text-3xl">Track your order</h1>
        <p className="mt-2 text-muted">Use the order number and email from your checkout. No account needed.</p>
        <Card className="mt-6 p-4 sm:p-5">
          <TrackForm />
        </Card>
      </div>
    </div>
  );
}
