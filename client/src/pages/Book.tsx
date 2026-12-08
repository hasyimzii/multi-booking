import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDateTime, toZonedDate } from "@mb/shared";
import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { ErrorText, PageTitle, Spinner } from "@/components/layout";
import { SlotPicker } from "@/components/SlotPicker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/utils";

export default function Book() {
  const { serviceId = "" } = useParams();
  const { data } = useCatalog();
  const nav = useNavigate();
  const qc = useQueryClient();
  const tz = data?.settings.timezone ?? "Asia/Jakarta";
  const [date, setDate] = useState(() => toZonedDate(new Date(), tz));
  const [slot, setSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const m = useMutation({
    mutationFn: () => api("/bookings", { body: { serviceId, startAt: slot, notes } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["my-bookings"] }); nav("/bookings"); },
    onError: () => qc.invalidateQueries({ queryKey: ["availability"] }),
  });

  if (!data) return <Spinner />;
  const service = data.services.find((s) => s.id === serviceId);
  if (!service) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageTitle>Book: {service.name}</PageTitle>
      <Card className="p-4 text-sm">
        {service.durationMin} min • <b>{rupiah(service.price, data.settings.currency)}</b>
      </Card>
      <SlotPicker serviceId={serviceId} date={date} onDate={(d) => { setDate(d); setSlot(null); }} value={slot} onChange={setSlot} />
      {slot && (
        <Card className="space-y-3 p-4">
          <p className="text-sm">Selected time: <b>{formatDateTime(slot, tz)}</b></p>
          <Textarea placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <ErrorText error={m.error} />
          <Button className="w-full" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Processing…" : "Confirm Booking"}</Button>
        </Card>
      )}
    </div>
  );
}
