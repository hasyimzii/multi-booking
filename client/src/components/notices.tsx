import { FlaskConical, Info } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";

/** Amber note for pages whose changes are kept in browser memory only. */
export function SimulationNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <Info className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-medium">Simulation only</p>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** Slim banner shown while signed in with one of the shared demo accounts. */
export function DemoBanner() {
  const { me } = useAuth();
  if (!me?.isDemo) return null;
  return (
    <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
      <FlaskConical className="mt-0.5 size-4 shrink-0" />
      <p>
        <b>Demo account.</b> Data is shared with other visitors and is reset periodically. Role and user changes are disabled.
      </p>
    </div>
  );
}
