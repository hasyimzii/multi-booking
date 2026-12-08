import { PERMISSIONS as P } from "@mb/shared";
import { CalendarCheck, LayoutDashboard, LogOut, ScrollText, Settings2, Shield, Store, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useCatalog } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

export function Protected({ children, perm }: { children: ReactNode; perm?: string }) {
  const { session, loading, can } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (perm && !can(perm)) return <p className="p-6 text-center text-muted-foreground">You don't have access to this page.</p>;
  return <>{children}</>;
}

export const Spinner = () => <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>;

export function Layout() {
  const { session, me, can, signOut } = useAuth();
  const { data } = useCatalog();
  const items: { to: string; label: string; icon: LucideIcon; show: boolean; end?: boolean }[] = [
    { to: "/", label: "Catalog", icon: Store, show: true, end: true },
    { to: "/bookings", label: "History", icon: CalendarCheck, show: !!session },
    { to: "/staff", label: "Dashboard", icon: LayoutDashboard, show: can(P.DASHBOARD_VIEW), end: true },
    { to: "/staff/bookings", label: "Booking", icon: CalendarCheck, show: can(P.BOOKING_MANAGE) },
    { to: "/staff/master", label: "Master", icon: Settings2, show: can(P.MASTER_MANAGE) },
    { to: "/admin/users", label: "User", icon: Users, show: can(P.USER_MANAGE) },
    { to: "/admin/roles", label: "Role", icon: Shield, show: can(P.ROLE_MANAGE) },
    { to: "/admin/logs", label: "Log", icon: ScrollText, show: can(P.LOG_VIEW) },
  ];
  return (
    <div className="min-h-dvh bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="truncate font-semibold">{data?.settings.name ?? "Booking"}</Link>
          {session ? (
            <div className="flex items-center gap-2">
              <span className="hidden max-w-40 truncate text-sm text-muted-foreground sm:block">{me?.fullName ?? me?.email}</span>
              <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out"><LogOut /></Button>
            </div>
          ) : (
            <Button asChild size="sm"><Link to="/login">Sign in</Link></Button>
          )}
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
          {items.filter((i) => i.show).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => cn("flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium",
                isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}>
              <i.icon className="size-4" />{i.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl p-4 pb-16"><Outlet /></main>
    </div>
  );
}

export const PageTitle = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="mb-4 flex items-center justify-between gap-2">
    <h1 className="text-xl font-semibold">{children}</h1>{action}
  </div>
);

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? <p className="text-sm text-destructive">{(error as Error).message}</p> : null;
