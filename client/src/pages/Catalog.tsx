import { Clock, MapPin, Phone, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalog } from "@/lib/catalog";
import { cn, rupiah } from "@/lib/utils";

const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** Image with a graceful fallback (gradient tile) when there is no URL or it fails to load. */
function Cover({ src, alt, seed, themed, className, children }: {
  src?: string | null; alt: string; seed: string; themed?: boolean; className?: string; children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const showImg = !!src && !failed;
  const h = hueOf(seed);
  const background = themed
    ? "linear-gradient(135deg, var(--primary), color-mix(in oklab, var(--primary) 55%, black))"
    : `linear-gradient(135deg, hsl(${h} 70% 58%), hsl(${(h + 45) % 360} 70% 42%))`;
  return (
    <div className={cn("relative overflow-hidden", className)} style={showImg ? undefined : { background }}>
      {showImg
        ? <img src={src!} alt={alt} loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />
        : !themed && <Sparkles aria-hidden className="absolute inset-0 m-auto size-8 text-white/70" />}
      {children}
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <Skeleton className="h-64 w-full rounded-2xl md:h-80" />
      <div className="flex gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8 w-20 rounded-full" />)}</div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="overflow-hidden"><Skeleton className="aspect-[16/10] rounded-none" /><div className="space-y-2 p-4"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-4/5" /><Skeleton className="h-8 w-full" /></div></Card>
        ))}
      </div>
    </div>
  );
}

export default function Catalog() {
  const { data, isLoading, error } = useCatalog();
  const [cat, setCat] = useState<string>("all");
  if (isLoading) return <CatalogSkeleton />;
  if (error || !data) return <p className="p-6 text-center text-destructive">Failed to load the catalog.</p>;

  const { settings, categories, services } = data;
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const usedCats = categories.filter((c) => services.some((s) => s.categoryId === c.id));
  const shown = cat === "all" ? services : services.filter((s) => s.categoryId === cat);
  // "From" price ignores free services (otherwise a free consultation makes it read "from IDR 0").
  const paid = services.filter((s) => s.price > 0);
  const cheapest = paid.length ? Math.min(...paid.map((s) => s.price)) : null;
  const goToServices = () => document.getElementById("services")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl text-white">
        <Cover src={settings.heroImageUrl} alt="" seed={settings.name} themed className="absolute inset-0" />
        {/* Scrim: strong enough that white text stays readable on any (even bright) photo.
            Dark at the bottom on mobile (text spans the width), dark on the left on desktop (text sits there). */}
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/40 to-black/5 md:bg-linear-to-r md:from-black/75 md:via-black/45 md:to-black/5" />
        <div className="relative max-w-2xl space-y-4 px-6 py-14 [text-shadow:0_1px_2px_rgb(0_0_0/0.5),0_2px_16px_rgb(0_0_0/0.45)] md:px-12 md:py-24">
          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">{settings.name}</h1>
          {settings.description && <p className="text-base font-medium text-white md:text-lg">{settings.description}</p>}
          {(settings.address || settings.phone) && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-white">
              {settings.address && <span className="flex items-center gap-1.5"><MapPin className="size-4" />{settings.address}</span>}
              {settings.phone && <span className="flex items-center gap-1.5"><Phone className="size-4" />{settings.phone}</span>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2">
            <Button size="lg" variant="secondary" onClick={goToServices}>Browse services</Button>
            {cheapest !== null && (
              <span className="text-sm font-medium text-white">{services.length} services · from {rupiah(cheapest, settings.currency)}</span>
            )}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="scroll-mt-20 space-y-4">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight md:text-2xl">Our services</h2>
        </div>

        {usedCats.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="tablist" aria-label="Filter by category">
            {[{ id: "all", name: "All" }, ...usedCats].map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)}
                className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  cat === c.id ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground")}>
                {c.name}
              </button>
            ))}
          </div>
        )}

        {services.length === 0 && <p className="py-10 text-center text-muted-foreground">No services yet.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((s) => (
            <Card key={s.id} className="group flex flex-col overflow-hidden transition-shadow hover:shadow-md">
              <Cover src={s.imageUrl} alt={s.name} seed={s.name} className="aspect-[16/10]">
                {catName.get(s.categoryId) && (
                  <Badge className="absolute bottom-2 left-2 border-transparent bg-background/90 text-foreground backdrop-blur">{catName.get(s.categoryId)}</Badge>
                )}
              </Cover>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex-1 space-y-1">
                  <h3 className="font-semibold leading-snug">{s.name}</h3>
                  {s.description && <p className="line-clamp-2 text-sm text-muted-foreground">{s.description}</p>}
                  <p className="flex items-center gap-1 pt-1 text-sm text-muted-foreground"><Clock className="size-3.5" />{s.durationMin} min</p>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{rupiah(s.price, settings.currency)}</span>
                  <Button asChild size="sm"><Link to={`/book/${s.id}`}>Book now</Link></Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
