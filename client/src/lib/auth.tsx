import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import type { Me } from "@mb/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { supabase } from "./supabase";

interface AuthCtx {
  session: Session | null; me: Me | null; loading: boolean;
  can: (...perms: string[]) => boolean; signOut: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (!s) qc.clear(); });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const meQuery = useQuery({ queryKey: ["me", session?.user.id], queryFn: () => api<Me>("/me"), enabled: !!session, retry: false });
  const me = meQuery.data ?? null;

  const value: AuthCtx = {
    session, me,
    loading: !ready || (!!session && meQuery.isLoading),
    can: (...perms) => !!me && perms.some((p) => me.permissions.includes(p)),
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
