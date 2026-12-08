import { useQuery } from "@tanstack/react-query";
import type { Category, Service, Settings } from "@mb/shared";
import { api } from "./api";

export interface Catalog { settings: Settings; categories: Category[]; services: Service[] }
export const useCatalog = () => useQuery({ queryKey: ["catalog"], queryFn: () => api<Catalog>("/catalog"), staleTime: 60_000 });
