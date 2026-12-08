import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Settings } from "@mb/shared";
import { useEffect, useState } from "react";
import { ErrorText } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";

export default function SettingsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["m-settings"], queryFn: () => api<Settings>("/master/settings") });
  const [f, setF] = useState<Record<string, any>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (q.data) setF(q.data); }, [q.data]);
  const m = useMutation({
    mutationFn: () => api("/master/settings", { method: "PUT", body: f }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["catalog"] }); qc.invalidateQueries({ queryKey: ["m-settings"] }); setSaved(true); },
  });
  const field = (name: string, label: string, type = "text", hint?: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} type={type} value={f[name] ?? ""} onChange={(e) => { setSaved(false); setF({ ...f, [name]: e.target.value }); }} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return (
    <Card className="max-w-xl p-4">
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        {field("name", "Business name")}
        <div className="grid gap-1.5"><Label htmlFor="description">Description</Label>
          <Textarea id="description" value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        {field("phone", "Phone")}
        {field("address", "Address")}
        {field("timezone", "Timezone (IANA)", "text", "Example: Asia/Jakarta, Asia/Makassar")}
        {field("currency", "Currency", "text", "Example: IDR")}
        {field("slotIntervalMin", "Slot interval (minutes)", "number")}
        {field("minAdvanceMin", "Min notice before start (minutes)", "number")}
        {field("maxAdvanceDays", "Max advance booking (days)", "number")}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={!!f.autoConfirm} onChange={(e) => setF({ ...f, autoConfirm: e.target.checked })} />
          Auto-confirm customer bookings
        </label>
        <ErrorText error={m.error} />
        {saved && <p className="text-sm text-emerald-700">Tersimpan.</p>}
        <Button disabled={m.isPending}>Save</Button>
      </form>
    </Card>
  );
}
