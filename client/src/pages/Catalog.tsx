import { Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { PageTitle, Spinner } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCatalog } from "@/lib/catalog";
import { rupiah } from "@/lib/utils";

export default function Catalog() {
  const { data, isLoading, error } = useCatalog();
  if (isLoading) return <Spinner />;
  if (error || !data) return <p className="p-6 text-center text-destructive">Failed to load the catalog.</p>;
  const { settings, categories, services } = data;
  return (
    <div className="space-y-6">
      <div>
        <PageTitle>{settings.name}</PageTitle>
        {settings.description && <p className="text-sm text-muted-foreground">{settings.description}</p>}
        <p className="mt-1 text-xs text-muted-foreground">{[settings.address, settings.phone].filter(Boolean).join(" • ")}</p>
      </div>
      {categories.map((c) => {
        const items = services.filter((s) => s.categoryId === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} className="space-y-2">
            <h2 className="font-semibold">{c.name}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((s) => (
                <Card key={s.id} className="flex flex-col justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">{s.name}</p>
                    {s.description && <p className="text-sm text-muted-foreground">{s.description}</p>}
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><Clock className="size-3.5" />{s.durationMin} min</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{rupiah(s.price, settings.currency)}</span>
                    <Button asChild size="sm"><Link to={`/book/${s.id}`}>Booking</Link></Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
      {services.length === 0 && <p className="text-center text-muted-foreground">No services yet.</p>}
    </div>
  );
}
