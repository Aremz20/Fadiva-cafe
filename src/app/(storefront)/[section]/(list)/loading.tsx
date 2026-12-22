export default function SectionLoading() {
  return (
    <div className="container-page py-8 sm:py-12" role="status" aria-label="Loading products">
      <div className="h-9 w-56 animate-pulse rounded bg-surface-3" />
      <div className="mt-4 h-5 w-full max-w-md animate-pulse rounded bg-surface-3" />
      <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:ml-[292px] xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-card border border-border">
            <div className="aspect-square animate-pulse bg-surface-3" />
            <div className="space-y-2 p-4">
              <div className="h-4 w-3/4 animate-pulse rounded bg-surface-3" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-surface-3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
