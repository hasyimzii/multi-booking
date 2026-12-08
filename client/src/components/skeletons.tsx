import { Card } from "./ui/card";
import { Skeleton } from "./ui/skeleton";

/** Placeholder rows shaped like the list cards used across the app. */
export function CardListSkeleton({ count = 3, cols = false }: { count?: number; cols?: boolean }) {
  return (
    <div className={cols ? "grid gap-3 sm:grid-cols-2" : "space-y-3"} role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </Card>
      ))}
    </div>
  );
}

export const PageSkeleton = () => (
  <div className="space-y-4" role="status" aria-label="Loading">
    <Skeleton className="h-7 w-40" />
    <CardListSkeleton />
  </div>
);

export const StatTilesSkeleton = () => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {Array.from({ length: 4 }, (_, i) => (
      <Card key={i} className="space-y-2 p-4"><Skeleton className="h-3 w-24" /><Skeleton className="h-6 w-16" /></Card>
    ))}
  </div>
);

export const ChartSkeleton = ({ rows = false }: { rows?: boolean }) => (
  <Card className="space-y-4 p-4 sm:p-6" role="status" aria-label="Loading chart">
    <div className="space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-24" /></div>
    {rows ? (
      <div className="space-y-4">
        {[85, 60, 40, 25].map((w, i) => <div key={i} className="space-y-1.5"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3" style={{ width: `${w}%` }} /></div>)}
      </div>
    ) : (
      <div className="flex h-44 items-end gap-3 pl-9">
        {[40, 65, 30, 80, 55, 70, 45].map((h, i) => <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />)}
      </div>
    )}
  </Card>
);

export const FormSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <Card className="max-w-xl space-y-4 p-4" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="space-y-2"><Skeleton className="h-3 w-28" /><Skeleton className="h-10 w-full" /></div>
    ))}
  </Card>
);
