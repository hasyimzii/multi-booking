import { useQuery } from "@tanstack/react-query";
import { formatTime, toZonedDate, type Slot } from "@mb/shared";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

export function SlotPicker({ serviceId, date, onDate, value, onChange }: {
  serviceId: string; date: string; onDate: (d: string) => void; value: string | null; onChange: (startAt: string) => void;
}) {
  const { data: catalog } = useCatalog();
  const tz = catalog?.settings.timezone ?? "Asia/Jakarta";
  const q = useQuery({
    queryKey: ["availability", serviceId, date],
    queryFn: () => api<{ slots: Slot[] }>(`/catalog/availability?serviceId=${serviceId}&date=${date}`),
    enabled: !!serviceId && !!date,
  });
  return (
    <div className="space-y-3">
      <Input type="date" value={date} min={toZonedDate(new Date(), tz)} onChange={(e) => onDate(e.target.value)} />
      {q.isLoading && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="status" aria-label="Loading slots">
          {Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-10" />)}
        </div>
      )}
      {q.data && q.data.slots.length === 0 && <p className="text-sm text-muted-foreground">No slots available on this date.</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {q.data?.slots.map((s) => (
          <button key={s.startAt} type="button" onClick={() => onChange(s.startAt)}
            className={cn("rounded-md border px-2 py-2 text-sm font-medium hover:bg-accent", value === s.startAt && "border-primary bg-primary text-primary-foreground hover:bg-primary")}>
            {formatTime(s.startAt, tz)}
          </button>
        ))}
      </div>
    </div>
  );
}
