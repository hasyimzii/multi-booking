import { supabase } from "./supabase";

const BASE = `${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/api`;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Native fetch HTTP client; automatically attaches the Supabase JWT. */
export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error ?? json?.message ?? (json?.error?.issues ? "Invalid data" : `Error ${res.status}`);
    throw new ApiError(res.status, typeof msg === "string" ? msg : "Invalid data");
  }
  return json as T;
}
