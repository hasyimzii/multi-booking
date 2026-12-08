import { useQuery } from "@tanstack/react-query";
import type { Role, UserRow } from "@mb/shared";
import { Info, Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/layout";
import { CardListSkeleton } from "@/components/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "@/lib/toast";

type Row = UserRow & { simulated?: boolean };

/**
 * SIMULATION ONLY: the list is loaded from the server once, but every change is kept in
 * local component state and is lost on refresh/navigation. Nothing is written to Supabase.
 * Real accounts are managed in the Supabase Dashboard.
 */
export default function AdminUsers() {
  const { me } = useAuth();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [f, setF] = useState<Record<string, any>>({});
  const users = useQuery({ queryKey: ["admin-users"], queryFn: () => api<UserRow[]>("/admin/users"), staleTime: Infinity });
  const roles = useQuery({ queryKey: ["admin-roles"], queryFn: () => api<Role[]>("/admin/roles") });

  useEffect(() => { if (users.data && rows === null) setRows(users.data); }, [users.data, rows]);

  const open = (u: Row | "new") => {
    setF(u === "new" ? { email: "", fullName: "", phone: "", roleId: roles.data?.find((r) => r.name === "customer")?.id ?? "", active: true } : { ...u });
    setEditing(u);
  };
  const roleName = (id: string) => roles.data?.find((r) => r.id === id)?.name ?? "?";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const patch = { email: f.email, fullName: f.fullName, phone: f.phone || null, roleId: f.roleId, roleName: roleName(f.roleId), active: !!f.active, simulated: true };
    if (editing === "new") {
      setRows([{ id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...patch }, ...(rows ?? [])]);
    } else {
      setRows((rows ?? []).map((r) => (r.id === (editing as Row).id ? { ...r, ...patch } : r)));
    }
    toast.success(editing === "new" ? "User added (simulation only, not saved)" : "User updated (simulation only, not saved)");
    setEditing(null);
  }

  const shown = (rows ?? []).filter((u) => u.email.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-3">
      <PageTitle action={<Button size="sm" onClick={() => open("new")}><Plus />User</Button>}>User Management</PageTitle>

      <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <Info className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">Simulation only</p>
          <p>
            Changes on this page are kept in your browser's memory and disappear when you refresh. Nothing is saved to Supabase.
            To create, edit, or delete real accounts, use the Supabase Dashboard: <b>Authentication → Users</b>. To change a user's
            role or active status, edit the <code>profiles</code> table in <b>Table Editor</b>.
          </p>
        </div>
      </div>

      <Input placeholder="Search email…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
      {users.error && <p className="text-sm text-destructive">{(users.error as Error).message}</p>}
      {rows === null && !users.error && <CardListSkeleton count={4} cols />}
      <div className="grid gap-2 sm:grid-cols-2">
        {shown.map((u) => (
          <Card key={u.id} className="flex items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{u.fullName || u.email}</p>
              <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              <div className="mt-1 flex gap-1">
                <Badge variant="outline">{u.roleName}</Badge>
                {!u.active && <Badge variant="destructive">inactive</Badge>}
                {u.simulated && <Badge variant="warning">simulated</Badge>}
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={() => open(u)} aria-label="Edit"><Pencil /></Button>
          </Card>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{editing === "new" ? "Add user" : "Edit user"} (simulation)</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <Input type="email" required placeholder="Email" value={f.email ?? ""} disabled={editing !== "new"} onChange={(e) => setF({ ...f, email: e.target.value })} />
            <Input required placeholder="Full name" value={f.fullName ?? ""} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
            <Input placeholder="Phone" value={f.phone ?? ""} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <Select required value={f.roleId ?? ""} disabled={editing !== "new" && (editing as Row)?.id === me?.id} onChange={(e) => setF({ ...f, roleId: e.target.value })}>
              <option value="">— role —</option>
              {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={!!f.active} disabled={editing !== "new" && (editing as Row)?.id === me?.id} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active
            </label>
            <p className="text-xs text-muted-foreground">Not saved to Supabase. Resets on refresh.</p>
            <Button>Apply (simulation)</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
