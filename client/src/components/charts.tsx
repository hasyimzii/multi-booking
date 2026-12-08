import type { DashboardSummary } from "@mb/shared";
import { useEffect, useState, type ReactNode } from "react";
import { cn, rupiah } from "@/lib/utils";
import { Card } from "./ui/card";

/* ---------- tooltip (one floating readout; keyboard focus shows the same content as hover) ---------- */
interface Tip { x: number; y: number; value: string; title: string; detail?: string }

function useTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("pointerdown", hide, true); // tap elsewhere dismisses (touch has no mouseleave)
    return () => { window.removeEventListener("scroll", hide, true); window.removeEventListener("pointerdown", hide, true); };
  }, [tip]);
  const show = (el: HTMLElement, t: Omit<Tip, "x" | "y">) => {
    const r = el.getBoundingClientRect();
    setTip({ x: Math.min(Math.max(r.left + r.width / 2, 90), window.innerWidth - 90), y: r.top, ...t });
  };
  const hide = () => setTip(null);
  /** Spread onto a hit target. */
  const bind = (t: Omit<Tip, "x" | "y">) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => e.pointerType === "mouse" && show(e.currentTarget, t),
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => e.pointerType === "mouse" && hide(),
    onFocus: (e: React.FocusEvent<HTMLElement>) => show(e.currentTarget, t),
    onBlur: hide,
    onClick: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget, t),
  });
  return { tip, bind };
}

function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div role="tooltip" style={{ left: tip.x, top: tip.y - 6 }}
      className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md">
      <p className="text-sm font-semibold tabular-nums text-popover-foreground">{tip.value}</p>
      <p className="text-muted-foreground">{tip.title}</p>
      {tip.detail && <p className="text-muted-foreground">{tip.detail}</p>}
    </div>
  );
}

/* ---------- card with a Chart/Table switch (the table view makes every value reachable without hovering) ---------- */
function ChartCard({ title, subtitle, chart, table }: { title: string; subtitle: string; chart: ReactNode; table: ReactNode }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const tab = (v: "chart" | "table", label: string) => (
    <button type="button" aria-pressed={view === v} onClick={() => setView(v)}
      className={cn("rounded px-2 py-1 text-xs font-medium", view === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
      {label}
    </button>
  );
  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div><h2 className="font-semibold leading-tight">{title}</h2><p className="text-xs text-muted-foreground">{subtitle}</p></div>
        <div className="flex shrink-0 gap-0.5 rounded-md bg-muted p-0.5">{tab("chart", "Chart")}{tab("table", "Table")}</div>
      </div>
      {view === "chart" ? chart : table}
    </Card>
  );
}

const Th = ({ children, right }: { children: ReactNode; right?: boolean }) =>
  <th className={cn("py-1.5 font-medium text-muted-foreground", right ? "text-right" : "text-left")}>{children}</th>;

/* ---------- helpers ---------- */
const dayFmt = (d: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));

/** Round the axis max up to a clean, even number (so the midpoint tick is a whole number). */
function niceMax(max: number) {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  const v = ([2, 4, 5, 10].find((m) => max <= m * p) ?? 10) * p;
  return v % 2 ? v + 1 : v;
}

/* ---------- bookings per day (columns; one series, today emphasised) ---------- */
export function DailyBookingsChart({ data, currency }: { data: DashboardSummary["daily"]; currency: string }) {
  const { tip, bind } = useTip();
  const max = Math.max(...data.map((d) => d.count), 0);
  const ymax = niceMax(max);
  const total = data.reduce((n, d) => n + d.count, 0);
  const peak = max > 0 ? data.findIndex((d) => d.count === max) : -1;
  const last = data.length - 1;

  const chart = (
    <div role="group" aria-label="Bookings per day, last 7 days">
      <div className="flex gap-2">
        <div className="relative h-44 w-7 shrink-0" aria-hidden>
          {[0, 0.5, 1].map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 text-[11px] tabular-nums text-muted-foreground" style={{ bottom: `${t * 100}%` }}>{Math.round(t * ymax)}</span>
          ))}
        </div>
        <div className="relative h-44 flex-1">
          {[0, 0.5, 1].map((t) => <div key={t} aria-hidden className="absolute inset-x-0 border-t border-border" style={{ bottom: `${t * 100}%` }} />)}
          <div className="absolute inset-0 flex">
            {data.map((d, i) => {
              const pct = (d.count / ymax) * 100;
              const isToday = i === last;
              const labelled = d.count > 0 && (isToday || i === peak); // label selectively: today and the peak
              const title = dayFmt(d.date, { weekday: "short", month: "short", day: "numeric" });
              return (
                <button key={d.date} type="button" aria-label={`${title}: ${d.count} bookings, revenue ${rupiah(d.revenue, currency)}`}
                  className="group relative flex h-full flex-1 items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...bind({ value: `${d.count} ${d.count === 1 ? "booking" : "bookings"}`, title, detail: `Revenue ${rupiah(d.revenue, currency)}` })}>
                  {labelled && <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold tabular-nums" style={{ bottom: `calc(${pct}% + 4px)` }}>{d.count}</span>}
                  <span style={{ height: `${pct}%` }}
                    className={cn("block w-full max-w-6 rounded-t-[4px] transition-colors group-hover:bg-[var(--chart-1)] group-focus-visible:bg-[var(--chart-1)]",
                      isToday ? "bg-[var(--chart-1)]" : "bg-[var(--chart-tint)]")} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="ml-9 mt-1.5 flex" aria-hidden>
        {data.map((d, i) => (
          <span key={d.date} className={cn("flex-1 text-center text-[11px]", i === last ? "font-semibold text-foreground" : "text-muted-foreground")}>
            {i === last ? "Today" : dayFmt(d.date, { weekday: "short" })}
          </span>
        ))}
      </div>
      {total === 0 && <p className="mt-3 text-center text-xs text-muted-foreground">No bookings in the last 7 days.</p>}
      <Tooltip tip={tip} />
    </div>
  );

  const table = (
    <table className="w-full text-sm">
      <thead><tr className="border-b"><Th>Date</Th><Th right>Bookings</Th><Th right>Revenue</Th></tr></thead>
      <tbody>
        {data.map((d) => (
          <tr key={d.date} className="border-b last:border-0">
            <td className="py-1.5">{dayFmt(d.date, { weekday: "short", month: "short", day: "numeric" })}</td>
            <td className="py-1.5 text-right tabular-nums">{d.count}</td>
            <td className="py-1.5 text-right tabular-nums">{rupiah(d.revenue, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return <ChartCard title="Bookings per day" subtitle={`${total} in the last 7 days · excludes cancelled`} chart={chart} table={table} />;
}

/* ---------- top services (ranked horizontal bars, one hue, value at the tip) ---------- */
export function TopServicesChart({ data, currency }: { data: DashboardSummary["topServices"]; currency: string }) {
  const { tip, bind } = useTip();
  const max = Math.max(...data.map((d) => d.count), 0);

  const chart = data.length === 0 ? (
    <p className="py-10 text-center text-sm text-muted-foreground">No bookings in the last 30 days.</p>
  ) : (
    <div role="group" aria-label="Top services by bookings, last 30 days">
      <ol className="space-y-4">
        {data.map((d) => (
          <li key={d.name} tabIndex={0} aria-label={`${d.name}: ${d.count} bookings, revenue ${rupiah(d.revenue, currency)}`}
            className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            {...bind({ value: `${d.count} ${d.count === 1 ? "booking" : "bookings"}`, title: d.name, detail: `Revenue ${rupiah(d.revenue, currency)}` })}>
            <p className="truncate text-sm">{d.name}</p>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-3 rounded-r-[4px] bg-[var(--chart-1)] transition-opacity group-hover:opacity-80" style={{ width: `${(d.count / max) * 85}%` }} />
              <span className="text-xs font-semibold tabular-nums">{d.count}</span>
            </div>
          </li>
        ))}
      </ol>
      <Tooltip tip={tip} />
    </div>
  );

  const table = (
    <table className="w-full text-sm">
      <thead><tr className="border-b"><Th>Service</Th><Th right>Bookings</Th><Th right>Revenue</Th></tr></thead>
      <tbody>
        {data.map((d) => (
          <tr key={d.name} className="border-b last:border-0">
            <td className="max-w-40 truncate py-1.5">{d.name}</td>
            <td className="py-1.5 text-right tabular-nums">{d.count}</td>
            <td className="py-1.5 text-right tabular-nums">{rupiah(d.revenue, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return <ChartCard title="Top services" subtitle="Last 30 days · by bookings" chart={chart} table={table} />;
}
