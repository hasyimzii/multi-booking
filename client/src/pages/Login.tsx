import { useQuery } from "@tanstack/react-query";
import { DEMO_ACCOUNTS, type DemoKey } from "@mb/shared";
import { Briefcase, Eye, EyeOff, Shield, User, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorText } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const DEMO_ICONS: Record<string, LucideIcon> = { admin: Shield, staff: Briefcase, customer: User };

// Sign-up is intentionally not offered: accounts are created manually in the Supabase Dashboard.
// Demo logins (when the server runs with DEMO_MODE=true) exchange a one-time token from the server for a
// normal Supabase session, so no password is ever shipped to the browser.
export default function Login() {
  const { session } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState<DemoKey | null>(null);
  const [showPw, setShowPw] = useState(false);
  const demo = useQuery({ queryKey: ["demo-status"], queryFn: () => api<{ enabled: boolean }>("/demo/status"), retry: false, staleTime: 5 * 60_000 });

  if (session) return <Navigate to={from} replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword(f);
    setBusy(false);
    if (error) return setErr(error);
    nav(from, { replace: true });
  }

  async function demoLogin(account: DemoKey) {
    setDemoBusy(account); setErr(null);
    try {
      const { tokenHash } = await api<{ tokenHash: string }>("/demo/login", { method: "POST", body: { account } });
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
      if (error) throw error;
      nav(from, { replace: true });
    } catch (e) {
      setErr(e instanceof Error ? e : new Error("Demo login failed"));
    } finally {
      setDemoBusy(null);
    }
  }

  const showDemo = demo.data?.enabled === true;
  const anyBusy = busy || demoBusy !== null;

  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 p-4">
      <Card className={cn("w-full", showDemo ? "max-w-lg" : "max-w-sm")}>
        <CardHeader><CardTitle>Sign in</CardTitle></CardHeader>
        <CardContent className="grid gap-5">
          {showDemo && (
            <section aria-labelledby="demo-title" className="grid gap-2">
              <h2 id="demo-title" className="text-sm font-medium">Try a demo</h2>
              <p className="text-xs text-muted-foreground">One click, no password. Pick a role to explore the app with sample data.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((a) => {
                  const Icon = DEMO_ICONS[a.role] ?? User;
                  return (
                    <button
                      key={a.key} type="button" disabled={anyBusy} onClick={() => demoLogin(a.key)}
                      className="flex items-start gap-3 rounded-lg border bg-background p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="size-4" /></span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{demoBusy === a.key ? "Signing in…" : `Try as ${a.title}`}</span>
                        <span className="block text-xs text-muted-foreground">{a.blurb}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="relative my-1 text-center text-xs text-muted-foreground">
                <span className="relative z-10 bg-card px-2">or sign in with your account</span>
                <span aria-hidden className="absolute inset-x-0 top-1/2 border-t" />
              </div>
            </section>
          )}

          <form onSubmit={submit} className="grid gap-3">
            <div className="grid gap-1.5"><Label htmlFor="e">Email</Label>
              <Input id="e" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label htmlFor="p">Password</Label>
              <div className="relative">
                <Input id="p" type={showPw ? "text" : "password"} required className="pr-10" value={f.password}
                  onChange={(e) => setF({ ...f, password: e.target.value })} />
                <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 size-10 text-muted-foreground"
                  aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>
                  {showPw ? <EyeOff /> : <Eye />}
                </Button>
              </div></div>
            <ErrorText error={err} />
            <Button disabled={anyBusy}>{busy ? "Processing…" : "Sign in"}</Button>
            <p className="text-center text-xs text-muted-foreground">Accounts are created by the administrator.</p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
