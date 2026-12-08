import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { toast, toastError } from "@/lib/toast";
import { useConfirm } from "./confirm";
import { CardListSkeleton } from "./skeletons";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { Input, Select, Textarea } from "./ui/input";
import { Label } from "./ui/label";

export interface Field {
  name: string; label: string; type: "text" | "number" | "textarea" | "select" | "checkbox";
  options?: { value: string; label: string }[]; datalist?: string[]; placeholder?: string; required?: boolean;
}

type Row = { id: string } & Record<string, any>;

/** Generic master-data CRUD: card list (mobile-first) + form dialog. */
export function MasterCrud({ title, singular, endpoint, queryKey, fields, defaults, summary, invalidate = [] }: {
  title: string; singular: string; endpoint: string; queryKey: string; fields: Field[]; defaults: Record<string, any>;
  summary: (row: Row) => ReactNode; invalidate?: string[];
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const list = useQuery({ queryKey: [queryKey], queryFn: () => api<Row[]>(endpoint) });
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});

  const refresh = () => { for (const k of [queryKey, "catalog", ...invalidate]) qc.invalidateQueries({ queryKey: [k] }); };
  const save = useMutation({
    mutationFn: () => editing === "new"
      ? api(endpoint, { method: "POST", body: form })
      : api(`${endpoint}/${(editing as Row).id}`, { method: "PUT", body: form }),
    onSuccess: () => { refresh(); setEditing(null); toast.success("Saved"); },
    onError: toastError,
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`${endpoint}/${id}`, { method: "DELETE" }),
    onSuccess: () => { refresh(); toast.success("Deleted"); },
    onError: toastError,
  });

  const open = (row: Row | "new") => { setForm(row === "new" ? { ...defaults } : { ...row }); save.reset(); setEditing(row); };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        <Button size="sm" onClick={() => open("new")}><Plus />Add</Button>
      </div>
      {list.isLoading && <CardListSkeleton count={4} cols />}
      {list.data?.length === 0 && <p className="text-sm text-muted-foreground">No data yet.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {list.data?.map((row) => (
          <Card key={row.id} className="flex items-center justify-between gap-2 p-3">
            <div className="min-w-0 flex-1">{summary(row)}</div>
            <div className="flex shrink-0">
              <Button variant="ghost" size="icon" onClick={() => open(row)} aria-label="Edit"><Pencil /></Button>
              <Button variant="ghost" size="icon" aria-label="Delete" disabled={del.isPending}
                onClick={async () => (await confirm({ title: `Delete this ${singular}?`, description: "This cannot be undone.", confirmText: "Delete", destructive: true })) && del.mutate(row.id)}><Trash2 className="text-destructive" /></Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>{editing === "new" ? "Add" : "Edit"} {singular}</DialogTitle>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            {fields.map((f) => (
              <div key={f.name} className={f.type === "checkbox" ? "flex items-center gap-2" : "grid gap-1.5"}>
                {f.type === "checkbox" ? (
                  <>
                    <input id={f.name} type="checkbox" className="size-4" checked={!!form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })} />
                    <Label htmlFor={f.name}>{f.label}</Label>
                  </>
                ) : (
                  <>
                    <Label htmlFor={f.name}>{f.label}</Label>
                    {f.type === "textarea" ? (
                      <Textarea id={f.name} value={form[f.name] ?? ""} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
                    ) : f.type === "select" ? (
                      <Select id={f.name} required={f.required} value={form[f.name] ?? ""} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}>
                        <option value="">— select —</option>
                        {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </Select>
                    ) : (
                      <>
                        <Input id={f.name} type={f.type} required={f.required} placeholder={f.placeholder} list={f.datalist ? `${f.name}-list` : undefined}
                          value={form[f.name] ?? ""} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
                        {f.datalist && <datalist id={`${f.name}-list`}>{f.datalist.map((d) => <option key={d} value={d} />)}</datalist>}
                      </>
                    )}
                  </>
                )}
              </div>
            ))}
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
