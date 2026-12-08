import { useQuery } from "@tanstack/react-query";
import type { Category, Resource } from "@mb/shared";
import { MasterCrud } from "@/components/MasterCrud";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { rupiah } from "@/lib/utils";

const Inactive = ({ active }: { active: boolean }) => (active ? null : <Badge variant="secondary" className="ml-2">inactive</Badge>);

export const Categories = () => (
  <MasterCrud title="Categories" singular="category" endpoint="/master/categories" queryKey="m-categories"
    defaults={{ name: "", description: "", sortOrder: 0, active: true }}
    fields={[
      { name: "name", label: "Name", type: "text", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "sortOrder", label: "Order", type: "number" },
      { name: "active", label: "Active", type: "checkbox" },
    ]}
    summary={(r) => <p className="truncate font-medium">{r.name}<Inactive active={r.active} /></p>} />
);

export function Resources() {
  return (
    <MasterCrud title="Resources (room / table / chair)" singular="resource" endpoint="/master/resources" queryKey="m-resources" invalidate={["m-resource-types"]}
      defaults={{ name: "", type: "", capacity: 1, active: true }}
      fields={[
        { name: "name", label: "Name", type: "text", required: true, placeholder: "Room A" },
        { name: "type", label: "Type", type: "text", required: true, placeholder: "room / table / chair" },
        { name: "capacity", label: "Capacity (people)", type: "number" },
        { name: "active", label: "Active", type: "checkbox" },
      ]}
      summary={(r) => (<><p className="truncate font-medium">{r.name}<Inactive active={r.active} /></p>
        <p className="text-sm text-muted-foreground">{r.type} • capacity {r.capacity}</p></>)} />
  );
}

export function Services() {
  const cats = useQuery({ queryKey: ["m-categories"], queryFn: () => api<Category[]>("/master/categories") });
  const res = useQuery({ queryKey: ["m-resources"], queryFn: () => api<Resource[]>("/master/resources") });
  const types = [...new Set((res.data ?? []).map((r) => r.type))];
  return (
    <MasterCrud title="Services" singular="service" endpoint="/master/services" queryKey="m-services"
      defaults={{ categoryId: "", name: "", description: "", durationMin: 60, price: 0, resourceType: "", imageUrl: "", active: true }}
      fields={[
        { name: "categoryId", label: "Categories", type: "select", required: true, options: (cats.data ?? []).map((c) => ({ value: c.id, label: c.name })) },
        { name: "name", label: "Name", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "imageUrl", label: "Image URL (optional)", type: "text", placeholder: "https://…" },
        { name: "durationMin", label: "Duration (minutes)", type: "number", required: true },
        { name: "price", label: "Price", type: "number", required: true },
        { name: "resourceType", label: "Requires resource type (optional)", type: "text", datalist: types, placeholder: "e.g. room" },
        { name: "active", label: "Active", type: "checkbox" },
      ]}
      summary={(r) => (<><p className="truncate font-medium">{r.name}<Inactive active={r.active} /></p>
        <p className="text-sm text-muted-foreground">{r.durationMin} min • {rupiah(r.price)}{r.resourceType && ` • ${r.resourceType}`}</p></>)} />
  );
}
