import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelDeadlineAt, customerCancelBlockReason, formatDateTime, isActiveStatus, type BookingRow } from "@mb/shared";
import { useConfirm } from "@/components/confirm";
import { ErrorText, PageTitle } from "@/components/layout";
import { CardListSkeleton } from "@/components/skeletons";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { toast, toastError } from "@/lib/toast";
import { rupiah } from "@/lib/utils";

export default function MyBookings() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const deadlineHours = cat?.settings.cancelDeadlineHours ?? 0;
  const q = useQuery({ queryKey: ["my-bookings"], queryFn: () => api<BookingRow[]>("/bookings/mine") });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/bookings/${id}/cancel`, { method: "POST", body: {} }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["my-bookings"] }); toast.success("Booking cancelled"); },
    onError: toastError,
  });
  const askCancel = async (b: BookingRow) => {
    const ok = await confirm({
      title: "Cancel this booking?",
      description: `${b.serviceName} on ${formatDateTime(b.startAt, tz)} will be cancelled.`,
      confirmText: "Cancel booking",
      destructive: true,
    });
    if (ok) cancel.mutate(b.id);
  };

  return (
    <div className="space-y-3">
      <PageTitle>Booking History</PageTitle>
      <ErrorText error={q.error} />
      {q.isLoading && <CardListSkeleton count={3} />}
      {q.data?.length === 0 && <p className="text-muted-foreground">No bookings yet.</p>}
      {q.data?.map((b) => {
        // Same rule the server enforces; the server stays the authority.
        const upcoming = isActiveStatus(b.status) && new Date(b.startAt).getTime() > Date.now();
        const blocked = upcoming ? customerCancelBlockReason(b, Date.now(), deadlineHours) : null;
        return (
          <Card key={b.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">{b.serviceName}{b.resourceName && <span className="text-muted-foreground"> • {b.resourceName}</span>}</p>
              <p className="text-sm text-muted-foreground">{formatDateTime(b.startAt, tz)} • {rupiah(b.price, cat?.settings.currency)}</p>
              {upcoming && deadlineHours > 0 && (
                <p className="text-xs text-muted-foreground">
                  {blocked ? "Cancellation is closed for this booking" : `Free cancellation until ${formatDateTime(cancelDeadlineAt(b.startAt, deadlineHours), tz)}`}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={b.status} />
              {upcoming && !blocked && (
                <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={() => askCancel(b)}>Cancel</Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
