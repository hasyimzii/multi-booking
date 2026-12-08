import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorText } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

// Sign-up is intentionally not offered: accounts are created manually in the Supabase Dashboard.
export default function Login() {
  const { session } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  if (session) return <Navigate to={from} replace />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithPassword(f);
    setBusy(false);
    if (error) return setErr(error);
    nav(from, { replace: true });
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle>Sign in</CardTitle></CardHeader>
        <CardContent>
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
            <Button disabled={busy}>{busy ? "Processing…" : "Sign in"}</Button>
            <p className="text-center text-xs text-muted-foreground">Accounts are created by the administrator.</p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
