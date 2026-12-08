import { useQuery } from "@tanstack/react-query";
import { formatDateTime, type AuditLog } from "@mb/shared";
import { useState } from "react";
import { ErrorText, PageTitle } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { CardListSkeleton } from "@/components/skeletons";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";

const LIMIT = 30;
const ENTITIES = ["booking", "category", "service", "resource", "schedule", "settings", "role", "user"];

export default function AdminLogs() {
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["admin-logs", entity, page],
    queryFn: () => api<AuditLog[]>(`/admin/logs?limit=${LIMIT}&offset=${page * LIMIT}${entity ? `&entity=${entity}` : ""}`),
  });
  return (
    <div className="space-y-3">
      <PageTitle>Activity Log</PageTitle>
      <Select className="max-w-xs" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(0); }}>
        <option value="">All entities</option>
        {ENTITIES.map((e) => <option key={e} value={e}>{e}</option>)}
      </Select>
      <ErrorText error={q.error} />
      {q.isLoading && <CardListSkeleton count={5} />}
      <div className="space-y-2">
        {q.data?.map((l) => (
          <Card key={l.id} className="p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <code className="font-medium">{l.action}</code>
              <span className="text-xs text-muted-foreground">{formatDateTime(l.createdAt, tz)}</span>
            </div>
            <p className="text-muted-foreground">{l.actorEmail ?? "system"}{l.entityId && ` • ${l.entity}:${l.entityId.slice(0, 8)}`}</p>
          </Card>
        ))}
        {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No logs.</p>}
      </div>
      <div className="flex justify-between">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button variant="outline" size="sm" disabled={(q.data?.length ?? 0) < LIMIT} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}
