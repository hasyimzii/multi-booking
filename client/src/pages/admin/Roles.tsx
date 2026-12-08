import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PERMISSION_LABELS, type Permission, type Role } from "@mb/shared";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { ErrorText, PageTitle } from "@/components/layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CardListSkeleton } from "@/components/skeletons";
import { useConfirm } from "@/components/confirm";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast, toastError } from "@/lib/toast";

export default function AdminRoles() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const roles = useQuery({ queryKey: ["admin-roles"], queryFn: () => api<Role[]>("/admin/roles") });
  const perms = useQuery({ queryKey: ["admin-perms"], queryFn: () => api<Permission[]>("/admin/permissions") });
  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [f, setF] = useState<{ name: string; description: string; permissions: string[] }>({ name: "", description: "", permissions: [] });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-roles"] });
  const save = useMutation({
    mutationFn: () => editing === "new" ? api("/admin/roles", { method: "POST", body: f }) : api(`/admin/roles/${(editing as Role).id}`, { method: "PUT", body: f }),
    onSuccess: () => { refresh(); setEditing(null); toast.success("Role saved"); },
    onError: toastError,
  });
  const del = useMutation({ mutationFn: (id: string) => api(`/admin/roles/${id}`, { method: "DELETE" }), onSuccess: () => { refresh(); toast.success("Role deleted"); }, onError: toastError });
  const open = (r: Role | "new") => {
    save.reset();
    setF(r === "new" ? { name: "", description: "", permissions: [] } : { name: r.name, description: r.description ?? "", permissions: r.permissions });
    setEditing(r);
  };
  const toggle = (p: string) => setF({ ...f, permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p] });
  const locked = editing !== "new" && editing?.name === "admin";

  return (
    <div className="space-y-3">
      <PageTitle action={<Button size="sm" onClick={() => open("new")}><Plus />Role</Button>}>Roles & Permissions</PageTitle>
      <ErrorText error={roles.error} />
      {roles.isLoading && <CardListSkeleton count={3} cols />}
      <div className="grid gap-2 sm:grid-cols-2">
        {roles.data?.map((r) => (
          <Card key={r.id} className="space-y-2 p-3">
            <div className="flex items-center justify-between">
              <p className="font-medium">{r.name} <span className="text-xs text-muted-foreground">({r.userCount} users)</span></p>
              <div>
                {r.name !== "admin" && <Button variant="ghost" size="icon" onClick={() => open(r)} aria-label="Edit"><Pencil /></Button>}
                {!r.isSystem && <Button variant="ghost" size="icon" aria-label="Delete" onClick={async () => (await confirm({ title: `Delete role "${r.name}"?`, description: "Users must be moved to another role first. This cannot be undone.", confirmText: "Delete", destructive: true })) && del.mutate(r.id)}><Trash2 className="text-destructive" /></Button>}
              </div>
            </div>
            <div className="flex flex-wrap gap-1">{r.permissions.map((p) => <Badge key={p} variant="secondary">{p}</Badge>)}</div>
          </Card>
        ))}
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{editing === "new" ? "Add role" : "Edit role"}</DialogTitle>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <Input required placeholder="nama-role" disabled={editing !== "new" && !!(editing as Role)?.isSystem} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Input placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            <div className="grid gap-2">
              {perms.data?.map((p) => (
                <label key={p} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4" disabled={locked} checked={f.permissions.includes(p)} onChange={() => toggle(p)} />
                  {PERMISSION_LABELS[p]} <code className="text-xs text-muted-foreground">{p}</code>
                </label>
              ))}
            </div>
            <Button disabled={save.isPending || locked}>Save</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
