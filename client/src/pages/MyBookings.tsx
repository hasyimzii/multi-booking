import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDateTime, type BookingRow } from "@mb/shared";
import { ErrorText, PageTitle, Spinner } from "@/components/layout";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/utils";

export default function MyBookings() {
  const qc = useQueryClient();
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const q = useQuery({ queryKey: ["my-bookings"], queryFn: () => api<BookingRow[]>("/bookings/mine") });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/bookings/${id}/cancel`, { method: "POST", body: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-bookings"] }),
  });
  if (q.isLoading) return <Spinner />;
  return (
    <div className="space-y-3">
      <PageTitle>Booking History</PageTitle>
      <ErrorText error={q.error ?? cancel.error} />
      {q.data?.length === 0 && <p className="text-muted-foreground">No bookings yet.</p>}
      {q.data?.map((b) => (
        <Card key={b.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">{b.serviceName}{b.resourceName && <span className="text-muted-foreground"> • {b.resourceName}</span>}</p>
            <p className="text-sm text-muted-foreground">{formatDateTime(b.startAt, tz)} • {rupiah(b.price, cat?.settings.currency)}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={b.status} />
            {["pending", "confirmed"].includes(b.status) && new Date(b.startAt) > new Date() && (
              <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={() => confirm("Cancel this booking?") && cancel.mutate(b.id)}>Cancel</Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
