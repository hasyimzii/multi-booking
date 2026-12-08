import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

// Supabase Transaction Pooler (pgbouncer) does not support prepared statements.
const queryClient = postgres(env.DATABASE_URL, { prepare: false, max: 3 });
export const db = drizzle(queryClient, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;
export { schema };
