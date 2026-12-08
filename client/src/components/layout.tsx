import { PERMISSIONS as P } from "@mb/shared";
import {
  CalendarCheck, CalendarDays, LayoutDashboard, LogIn, LogOut, Menu, ScrollText, Settings2, Shield, Store, Users, type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useCatalog } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";

export function Protected({ children, perm }: { children: ReactNode; perm?: string }) {
  const { session, loading, can } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (perm && !can(perm)) return <p className="p-6 text-center text-muted-foreground">You don't have access to this page.</p>;
  return <>{children}</>;
}

export const Spinner = () => <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>;

interface NavItem { to: string; label: string; icon: LucideIcon; show: boolean; end?: boolean; group: "General" | "Staff" | "Admin" }

function useNavItems(): NavItem[] {
  const { session, can } = useAuth();
  const items: NavItem[] = [
    { to: "/", label: "Catalog", icon: Store, show: true, end: true, group: "General" },
    { to: "/bookings", label: "My bookings", icon: CalendarCheck, show: !!session, group: "General" },
    { to: "/staff", label: "Dashboard", icon: LayoutDashboard, show: can(P.DASHBOARD_VIEW), end: true, group: "Staff" },
    { to: "/staff/bookings", label: "Bookings", icon: CalendarDays, show: can(P.BOOKING_MANAGE), group: "Staff" },
    { to: "/staff/master", label: "Master data", icon: Settings2, show: can(P.MASTER_MANAGE), group: "Staff" },
    { to: "/admin/users", label: "Users", icon: Users, show: can(P.USER_MANAGE), group: "Admin" },
    { to: "/admin/roles", label: "Roles", icon: Shield, show: can(P.ROLE_MANAGE), group: "Admin" },
    { to: "/admin/logs", label: "Activity log", icon: ScrollText, show: can(P.LOG_VIEW), group: "Admin" },
  ];
  return items.filter((i) => i.show);
}

function UserBlock() {
  const { me } = useAuth();
  const initial = (me?.fullName ?? me?.email ?? "?").charAt(0).toUpperCase();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{initial}</div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{me?.fullName ?? me?.email}</p>
        <p className="truncate text-xs capitalize text-muted-foreground">{me?.roleName}</p>
      </div>
    </div>
  );
}

function Sidebar({ items }: { items: NavItem[] }) {
  const { session, signOut } = useAuth();
  const { data } = useCatalog();
  const groups = (["General", "Staff", "Admin"] as const).map((g) => ({ g, list: items.filter((i) => i.group === g) })).filter((x) => x.list.length);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background md:flex">
      <Link to="/" className="flex h-16 shrink-0 items-center gap-2 border-b px-5 font-semibold">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><CalendarDays className="size-4" /></span>
        <span className="truncate">{data?.settings.name ?? "Booking"}</span>
      </Link>
      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {groups.map(({ g, list }) => (
          <div key={g} className="space-y-1">
            {groups.length > 1 && <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{g}</p>}
            {list.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end}
                className={({ isActive }) => cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
                <i.icon className="size-4" />{i.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="space-y-3 border-t p-3">
        {session ? (
          <>
            <UserBlock />
            <Button variant="outline" size="sm" className="w-full" onClick={signOut}><LogOut />Sign out</Button>
          </>
        ) : (
          <Button asChild className="w-full"><Link to="/login"><LogIn />Sign in</Link></Button>
        )}
      </div>
    </aside>
  );
}

const BAR_SLOTS = 4; // nav items shown directly in the bottom bar; the rest go under "More"

function BottomBar({ items }: { items: NavItem[] }) {
  const { session, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const shown = items.slice(0, BAR_SLOTS);
  const overflow = items.slice(BAR_SLOTS);
  const base = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors";
  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
        {shown.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => cn(base, isActive ? "text-primary" : "text-muted-foreground")}>
            <i.icon className="size-5" /><span className="max-w-full truncate px-1">{i.label}</span>
          </NavLink>
        ))}
        {session ? (
          <button type="button" onClick={() => setOpen(true)} className={cn(base, "text-muted-foreground")}>
            <Menu className="size-5" /><span>{overflow.length ? "More" : "Account"}</span>
          </button>
        ) : (
          <Link to="/login" className={cn(base, "text-muted-foreground")}><LogIn className="size-5" /><span>Sign in</span></Link>
        )}
      </nav>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <DialogTitle className="sr-only">Menu</DialogTitle>
          <UserBlock />
          {overflow.length > 0 && (
            <div className="grid gap-1">
              {overflow.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setOpen(false)}
                  className={({ isActive }) => cn("flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium",
                    isActive ? "bg-primary/10 text-primary" : "hover:bg-accent")}>
                  <i.icon className="size-4" />{i.label}
                </NavLink>
              ))}
            </div>
          )}
          <Button variant="outline" onClick={() => { setOpen(false); signOut(); }}><LogOut />Sign out</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Layout() {
  const { data } = useCatalog();
  const items = useNavItems();
  return (
    <div className="min-h-dvh bg-muted/30">
      <Sidebar items={items} />
      <header className="sticky top-0 z-20 flex h-14 items-center border-b bg-background px-4 md:hidden">
        <Link to="/" className="flex items-center gap-2 truncate font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground"><CalendarDays className="size-4" /></span>
          <span className="truncate">{data?.settings.name ?? "Booking"}</span>
        </Link>
      </header>
      <div className="md:pl-64">
        <main className="mx-auto max-w-5xl p-4 pb-24 md:p-8 md:pb-10"><Outlet /></main>
      </div>
      <BottomBar items={items} />
    </div>
  );
}

export const PageTitle = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="mb-5 flex items-center justify-between gap-2">
    <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{children}</h1>{action}
  </div>
);

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? <p className="text-sm text-destructive">{(error as Error).message}</p> : null;
