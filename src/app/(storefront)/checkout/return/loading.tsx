import { Loader2 } from 'lucide-react';

export default function ReturnLoading() {
  return (
    <div role="status" className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-accent" aria-hidden="true" />
      <p className="text-lg">Checking your payment…</p>
      <p className="text-sm text-muted">Please keep this page open.</p>
    </div>
  );
}
