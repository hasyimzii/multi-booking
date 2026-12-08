import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

// Supabase Transaction Pooler (pgbouncer) does not support prepared statements.
// - idle_timeout / max_lifetime: recycle connections before the pooler or the network silently drops them
//   (a dead pooled socket makes queries hang until the request is cut off -> ERR_EMPTY_RESPONSE).
// - connect_timeout: fail fast instead of hanging.
// - Cached on globalThis so `bun --hot` reloads reuse one pool instead of leaking a new one per reload.
const g = globalThis as unknown as { __mbSql?: ReturnType<typeof postgres> };
const queryClient = (g.__mbSql ??= postgres(env.DATABASE_URL, {
  prepare: false, max: 3, idle_timeout: 20, max_lifetime: 60 * 5, connect_timeout: 10,
}));
export const db = drizzle(queryClient, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;
export { schema };
