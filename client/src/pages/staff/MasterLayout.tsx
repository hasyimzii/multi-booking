import { NavLink, Outlet } from "react-router-dom";
import { PageTitle } from "@/components/layout";
import { cn } from "@/lib/utils";

const tabs = [["settings", "Business"], ["categories", "Categories"], ["services", "Services"], ["resources", "Resources"], ["schedules", "Schedule"]];

export default function MasterLayout() {
  return (
    <div>
      <PageTitle>Master Data</PageTitle>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b">
        {tabs.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) => cn("shrink-0 border-b-2 px-3 py-2 text-sm font-medium",
            isActive ? "border-primary text-primary" : "border-transparent text-muted-foreground")}>{label}</NavLink>
        ))}
      </div>
      <Outlet />
    </div>
  );
}
