import { Outlet, useLocation } from "react-router-dom";
import { MASTER_SECTIONS, PageTitle } from "@/components/layout";

// Section navigation lives in the sidebar / bottom-bar menu ("Master data" accordion).
export default function MasterLayout() {
  const { pathname } = useLocation();
  const section = MASTER_SECTIONS.find((s) => pathname.startsWith(s.to))?.label ?? "Master data";
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Master data</p>
      <PageTitle>{section}</PageTitle>
      <Outlet />
    </div>
  );
}
