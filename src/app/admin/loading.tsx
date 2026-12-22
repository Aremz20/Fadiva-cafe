export default function AdminLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded bg-surface-3" />
      <div className="h-40 animate-pulse rounded-lg bg-surface-3" />
      <div className="h-64 animate-pulse rounded-lg bg-surface-3" />
    </div>
  );
}
