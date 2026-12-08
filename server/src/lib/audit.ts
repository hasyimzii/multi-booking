import type { Executor } from "../db/client";
import { db, schema } from "../db/client";
import type { AuthUser } from "../middleware/auth";

export async function audit(
  actor: Pick<AuthUser, "id" | "email"> | null,
  action: string,
  entity: string,
  entityId?: string | null,
  meta?: unknown,
  ex: Executor = db,
) {
  await ex.insert(schema.auditLogs).values({
    actorId: actor?.id ?? null, actorEmail: actor?.email ?? null, action, entity, entityId: entityId ?? null, meta: meta ?? null,
  });
}
