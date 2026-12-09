import { useQuery } from "@tanstack/react-query";
import { ALL_PERMISSIONS, PERMISSION_LABELS, type Role } from "@mb/shared";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorText, PageTitle } from "@/components/layout";
import { SimulationNotice } from "@/components/notices";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CardListSkeleton } from "@/components/skeletons";
import { useConfirm } from "@/components/confirm";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";

type Row = Role & { simulated?: boolean };

/**
 * SIMULATION ONLY (same idea as User Management): the roles are loaded from the server once, but every
 * change lives in local component state and is lost on refresh/navigation. Nothing is written to the database.
 * The server still exposes the role write endpoints; this page just does not call them.
 */
export default function AdminRoles() {
  const confirm = useConfirm();
  const roles = useQuery({ queryKey: ["admin-roles"], queryFn: () => api<Role[]>("/admin/roles"), staleTime: Infinity });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [f, setF] = useState<{ name: string; description: string; permissions: string[] }>({ name: "", description: "", permissions: [] });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => { if (roles.data && rows === null) setRows(roles.data); }, [roles.data, rows]);

  const open = (r: Row | "new") => {
    setFormError(null);
    setF(r === "new" ? { name: "", description: "", permissions: [] } : { name: r.name, description: r.description ?? "", permissions: r.permissions });
    setEditing(r);
  };
  const toggle = (p: string) => setF({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p] });
  const locked = editing !== "new" && editing?.name === "admin";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = f.name.trim();
    const list = rows ?? [];
    if (!name) return setFormError("Role name is required");
    if (list.some((r) => r.name.toLowerCase() === name.toLowerCase() && r !== editing)) return setFormError("Role name is already taken");
    const patch = { name, description: f.description.trim() || null, permissions: f.permissions };
    if (editing === "new") {
      setRows([...list, { id: crypto.randomUUID(), isSystem: false, userCount: 0, simulated: true, ...patch }].sort((a, b) => a.name.localeCompare(b.name)));
    } else {
      setRows(list.map((r) => (r.id === (editing as Row).id ? { ...r, ...patch, simulated: true } : r)));
    }
    toast.success(editing === "new" ? "Role added (simulation only, not saved)" : "Role updated (simulation only, not saved)");
    setEditing(null);
  }

  async function remove(r: Row) {
    // Same rules as the server endpoint.
    if (r.isSystem) return toast.error("System roles cannot be deleted");
    if ((r.userCount ?? 0) > 0) return toast.error("Role is still assigned to users");
    const ok = await confirm({ title: `Delete role "${r.name}"?`, description: "Simulation only: it comes back when you refresh.", confirmText: "Delete", destructive: true });
    if (!ok) return;
    setRows((rows ?? []).filter((x) => x.id !== r.id));
    toast.success("Role deleted (simulation only, not saved)");
  }

  return (
    <div className="space-y-3">
      <PageTitle action={<Button size="sm" onClick={() => open("new")}><Plus />Role</Button>}>Roles & Permissions</PageTitle>

      <SimulationNotice>
        Changes on this page are kept in your browser's memory and disappear when you refresh. Nothing is saved to the database.
        To change real permissions, edit the <code>permissions</code> column of the <code>roles</code> table in the Supabase <b>Table Editor</b>.
      </SimulationNotice>

      <ErrorText error={roles.error} />
      {rows === null && !roles.error && <CardListSkeleton count={3} cols />}
      <div className="grid gap-2 sm:grid-cols-2">
        {rows?.map((r) => (
          <Card key={r.id} className="space-y-2 p-3">
            <div className="flex items-center justify-between">
              <p className="font-medium">
                {r.name} <span className="text-xs text-muted-foreground">({r.userCount ?? 0} users)</span>{" "}
                {r.simulated && <Badge variant="warning">simulated</Badge>}
              </p>
              <div>
                {r.name !== "admin" && <Button variant="ghost" size="icon" onClick={() => open(r)} aria-label="Edit"><Pencil /></Button>}
                {!r.isSystem && <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => remove(r)}><Trash2 className="text-destructive" /></Button>}
              </div>
            </div>
            <div className="flex flex-wrap gap-1">{r.permissions.map((p) => <Badge key={p} variant="secondary">{p}</Badge>)}</div>
          </Card>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{editing === "new" ? "Add role" : "Edit role"} (simulation)</DialogTitle>
          <form className="grid gap-3" onSubmit={submit}>
            <Input required placeholder="role-name" disabled={editing !== "new" && !!(editing as Row)?.isSystem} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Input placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            <div className="grid gap-2">
              {ALL_PERMISSIONS.map((p) => (
                <label key={p} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" disabled={locked} checked={f.permissions.includes(p)} onChange={() => toggle(p)} />
                  {PERMISSION_LABELS[p]} <code className="text-xs text-muted-foreground">{p}</code>
                </label>
              ))}
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <p className="text-xs text-muted-foreground">Not saved to the database. Resets on refresh.</p>
            <Button disabled={locked}>Apply (simulation)</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
