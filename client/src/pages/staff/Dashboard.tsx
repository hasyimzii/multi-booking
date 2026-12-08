import { useQuery } from "@tanstack/react-query";
import { formatTime, type DashboardSummary } from "@mb/shared";
import { PageTitle, Spinner } from "@/components/layout";
import { StatusBadge } from "@/components/StatusBadge";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/utils";

export default function StaffDashboard() {
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api<DashboardSummary>("/dashboard"), refetchInterval: 60_000 });
  if (!q.data) return <Spinner />;
  const d = q.data;
  const stats = [
    { label: "Today's bookings", value: d.todayTotal },
    { label: "Today's revenue", value: rupiah(d.todayRevenue, cat?.settings.currency) },
    { label: "Next 7 days", value: d.weekTotal },
    { label: "Pending confirmation", value: d.pendingTotal },
  ];
  return (
    <div className="space-y-4">
      <PageTitle>Dashboard</PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-xl font-semibold">{s.value}</p>
          </Card>
        ))}
      </div>
      <h2 className="font-semibold">Next today</h2>
      {d.upcoming.length === 0 && <p className="text-sm text-muted-foreground">No active bookings left today.</p>}
      {d.upcoming.map((b) => (
        <Card key={b.id} className="flex items-center justify-between gap-2 p-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{formatTime(b.startAt, tz)} • {b.serviceName}</p>
            <p className="truncate text-sm text-muted-foreground">{b.customerName ?? "-"}{b.resourceName && ` • ${b.resourceName}`}</p>
          </div>
          <StatusBadge status={b.status} />
        </Card>
      ))}
    </div>
  );
}
