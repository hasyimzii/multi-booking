import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Resource, ScheduleEntry } from "@mb/shared";
import { useEffect, useState } from "react";
import { ErrorText } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { api } from "@/lib/api";

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
type Day = { enabled: boolean; openTime: string; closeTime: string };
const blank = (): Day[] => DAYS.map(() => ({ enabled: false, openTime: "09:00", closeTime: "17:00" }));

export default function Schedules() {
  const qc = useQueryClient();
  const [target, setTarget] = useState<string>(""); // "" = business hours
  const [days, setDays] = useState<Day[]>(blank());
  const [saved, setSaved] = useState(false);
  const res = useQuery({ queryKey: ["m-resources"], queryFn: () => api<Resource[]>("/master/resources") });
  const sched = useQuery({ queryKey: ["m-schedules"], queryFn: () => api<ScheduleEntry[]>("/master/schedules") });

  useEffect(() => {
    if (!sched.data) return;
    const next = blank();
    for (const e of sched.data.filter((s) => (s.resourceId ?? "") === target)) {
      next[e.dayOfWeek] = { enabled: true, openTime: e.openTime.slice(0, 5), closeTime: e.closeTime.slice(0, 5) };
    }
    setDays(next); setSaved(false);
  }, [sched.data, target]);

  const m = useMutation({
    mutationFn: () => api("/master/schedules", { method: "PUT", body: {
      resourceId: target || null,
      entries: days.map((d, dayOfWeek) => ({ ...d, dayOfWeek })).filter((d) => d.enabled).map(({ dayOfWeek, openTime, closeTime }) => ({ dayOfWeek, openTime, closeTime })),
    } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["m-schedules"] }); setSaved(true); },
  });
  const set = (i: number, patch: Partial<Day>) => { setSaved(false); setDays(days.map((d, j) => (i === j ? { ...d, ...patch } : d))); };

  return (
    <div className="max-w-xl space-y-3">
      <Select value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">Business hours (default)</option>
        {res.data?.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.type})</option>)}
      </Select>
      {target && <p className="text-xs text-muted-foreground">If this resource has no schedule, business hours are used.</p>}
      <Card className="divide-y">
        {days.map((d, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 p-3">
            <label className="flex w-24 items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="size-4" checked={d.enabled} onChange={(e) => set(i, { enabled: e.target.checked })} />{DAYS[i]}
            </label>
            {d.enabled ? (
              <>
                <Input type="time" className="w-28" value={d.openTime} onChange={(e) => set(i, { openTime: e.target.value })} />
                <span>–</span>
                <Input type="time" className="w-28" value={d.closeTime} onChange={(e) => set(i, { closeTime: e.target.value })} />
              </>
            ) : <span className="text-sm text-muted-foreground">Closed</span>}
          </div>
        ))}
      </Card>
      <ErrorText error={m.error} />
      {saved && <p className="text-sm text-emerald-700">Tersimpan.</p>}
      <Button onClick={() => m.mutate()} disabled={m.isPending}>Save schedule</Button>
    </div>
  );
}
