export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

/** A card-shaped loading placeholder. */
export function SkeletonCard({
  lines = 3,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={`card p-6 ${className}`}>
      <Skeleton className="mb-4 h-4 w-1/3" />
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} className={`h-3 ${i === lines - 1 ? "w-2/3" : "w-full"}`} />
        ))}
      </div>
    </div>
  );
}

/** Row of KPI-shaped placeholders. */
export function SkeletonKpis({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-5">
          <Skeleton className="mb-5 h-3 w-1/2" />
          <Skeleton className="h-8 w-2/3" />
        </div>
      ))}
    </div>
  );
}

/** Chart-shaped placeholder inside a card. */
export function SkeletonChart({ height = 240 }: { height?: number }) {
  return (
    <div className="card p-5">
      <Skeleton className="mb-4 h-4 w-1/4" />
      <div className="skeleton w-full" style={{ height }} aria-hidden />
    </div>
  );
}

/** Full-page pending layout — used as the route Suspense fallback. */
export function PagePending() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-80" />
      </div>
      <SkeletonKpis />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonCard lines={5} />
        <SkeletonCard lines={5} />
      </div>
    </div>
  );
}
