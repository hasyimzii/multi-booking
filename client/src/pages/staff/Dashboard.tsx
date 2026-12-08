import { useQuery } from "@tanstack/react-query";
import { formatTime, type DashboardSummary } from "@mb/shared";
import { DailyBookingsChart, TopServicesChart } from "@/components/charts";
import { ErrorText, PageTitle } from "@/components/layout";
import { ChartSkeleton, StatTilesSkeleton } from "@/components/skeletons";
import { StatusBadge } from "@/components/StatusBadge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/utils";

export default function StaffDashboard() {
  const { data: cat } = useCatalog();
  const tz = cat?.settings.timezone ?? "Asia/Jakarta";
  const currency = cat?.settings.currency ?? "IDR";
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => api<DashboardSummary>("/dashboard"), refetchInterval: 60_000 });
  const d = q.data;

  const stats = d && [
    { label: "Today's bookings", value: d.todayTotal },
    { label: "Today's revenue", value: rupiah(d.todayRevenue, currency) },
    { label: "Next 7 days", value: d.weekTotal },
    { label: "Pending confirmation", value: d.pendingTotal },
  ];

  return (
    <div className="space-y-4">
      <PageTitle>Dashboard</PageTitle>
      <ErrorText error={q.error} />

      {stats ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="mt-1 text-xl font-semibold">{s.value}</p>
            </Card>
          ))}
        </div>
      ) : <StatTilesSkeleton />}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">{d ? <DailyBookingsChart data={d.daily} currency={currency} /> : <ChartSkeleton />}</div>
        <div className="lg:col-span-2">{d ? <TopServicesChart data={d.topServices} currency={currency} /> : <ChartSkeleton rows />}</div>
      </div>

      <h2 className="pt-2 font-semibold">Next today</h2>
      {!d && (
        <div className="space-y-2" role="status" aria-label="Loading">
          {[0, 1, 2].map((i) => <Card key={i} className="flex items-center justify-between p-3"><div className="space-y-2"><Skeleton className="h-4 w-44" /><Skeleton className="h-3 w-32" /></div><Skeleton className="h-6 w-20 rounded-full" /></Card>)}
        </div>
      )}
      {d?.upcoming.length === 0 && <p className="text-sm text-muted-foreground">No active bookings left today.</p>}
      {d?.upcoming.map((b) => (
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
