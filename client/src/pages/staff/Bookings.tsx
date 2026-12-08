import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BOOKING_STATUSES, BOOKING_STATUS_LABELS, formatTime, toZonedDate, type BookingRow, type BookingStatus } from "@mb/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ErrorText, PageTitle } from "@/components/layout";
import { CardListSkeleton } from "@/components/skeletons";
import { SlotPicker } from "@/components/SlotPicker";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { toast, toastError } from "@/lib/toast";

export default function StaffBookings() {
  const qc = useQueryClient();
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const [date, setDate] = useState(() => toZonedDate(new Date(), tz));
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["staff-bookings", date], queryFn: () => api<BookingRow[]>(`/bookings?date=${date}`) });
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: BookingStatus }) => api(`/bookings/${v.id}/status`, { method: "PATCH", body: { status: v.status } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff-bookings"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Status updated"); },
    onError: toastError,
  });

  return (
    <div className="space-y-3">
      <PageTitle action={<Button size="sm" onClick={() => setOpen(true)}><Plus />Manual booking</Button>}>Booking</PageTitle>
      <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="max-w-xs" />
      <ErrorText error={q.error} />
      {q.isLoading && <CardListSkeleton count={4} />}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No bookings on this date.</p>}
      {q.data?.map((b) => (
        <Card key={b.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium">{formatTime(b.startAt, tz)}–{formatTime(b.endAt, tz)} • {b.serviceName}</p>
            <p className="text-sm text-muted-foreground">
              {b.customerName ?? "-"}{b.customerPhone && ` (${b.customerPhone})`}{b.resourceName && ` • ${b.resourceName}`}
            </p>
            {b.notes && <p className="text-xs italic text-muted-foreground">“{b.notes}”</p>}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={b.status} />
            <Select className="h-8 w-36 text-sm" value={b.status} onChange={(e) => setStatus.mutate({ id: b.id, status: e.target.value as BookingStatus })}>
              {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{BOOKING_STATUS_LABELS[s]}</option>)}
            </Select>
          </div>
        </Card>
      ))}
      <ManualDialog open={open} onClose={() => setOpen(false)} defaultDate={date} />
    </div>
  );
}

function ManualDialog({ open, onClose, defaultDate }: { open: boolean; onClose: () => void; defaultDate: string }) {
  const qc = useQueryClient();
  const { data: cat } = useCatalog();
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [slot, setSlot] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const m = useMutation({
    mutationFn: () => api("/bookings/manual", { body: { serviceId, startAt: slot, guestName, guestPhone } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff-bookings"] }); qc.invalidateQueries({ queryKey: ["dashboard"] });
      setSlot(null); setGuestName(""); setGuestPhone(""); onClose();
      toast.success("Booking created");
    },
    onError: toastError,
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Manual booking</DialogTitle>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <Select required value={serviceId} onChange={(e) => { setServiceId(e.target.value); setSlot(null); }}>
            <option value="">— select service —</option>
            {cat?.services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.durationMin} min)</option>)}
          </Select>
          {serviceId && <SlotPicker serviceId={serviceId} date={date} onDate={(d) => { setDate(d); setSlot(null); }} value={slot} onChange={setSlot} />}
          <Input required placeholder="Customer name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
          <Input placeholder="Phone number" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
          <Button disabled={!slot || m.isPending}>{m.isPending ? "Saving…" : "Save"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
