import * as React from "react";
import { cn } from "@/lib/utils";

const mk = (base: string) => {
  const C = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...p }, ref) => (
    <div ref={ref} className={cn(base, className)} {...p} />
  ));
  return C;
};
export const Card = mk("rounded-xl border bg-card text-card-foreground shadow-sm");
export const CardHeader = mk("flex flex-col gap-1.5 p-4 sm:p-6");
export const CardTitle = mk("font-semibold leading-none tracking-tight");
export const CardDescription = mk("text-sm text-muted-foreground");
export const CardContent = mk("p-4 pt-0 sm:p-6 sm:pt-0");
