import { zValidator } from "@hono/zod-validator";
import { asc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import type { z } from "zod";
import { categorySchema, PERMISSIONS, resourceSchema, scheduleSetSchema, serviceSchema, settingsSchema } from "@mb/shared";
import { db, schema } from "../db/client";
import { audit } from "../lib/audit";
import { getSettings } from "../lib/availability";
import { conflict, notFound, pgErrorCode } from "../lib/errors";
import { authenticate, requireAny, type AppEnv } from "../middleware/auth";

/** Generic CRUD for simple master data. */
function crud(entity: string, table: any, zodSchema: z.ZodType<any>, order: any[]) {
  return new Hono<AppEnv>()
    .get("/", async (c) => c.json(await db.select().from(table).orderBy(...order)))
    .post("/", zValidator("json", zodSchema as any), async (c) => {
      const [row] = await db.insert(table).values((c.req.valid("json" as never) as any)).returning();
      await audit(c.get("user"), `${entity}.create`, entity, row.id, row);
      return c.json(row, 201);
    })
    .put("/:id", zValidator("json", zodSchema as any), async (c) => {
      const id = c.req.param("id");
      const [row] = await db.update(table).set((c.req.valid("json" as never) as any)).where(eq(table.id, id)).returning();
      if (!row) throw notFound();
      await audit(c.get("user"), `${entity}.update`, entity, id, row);
      return c.json(row);
    })
    .delete("/:id", async (c) => {
      const id = c.req.param("id");
      try {
        const [row] = await db.delete(table).where(eq(table.id, id)).returning();
        if (!row) throw notFound();
      } catch (e) {
        if (pgErrorCode(e) === "23503") throw conflict("Data is still in use. Deactivate it instead.");
        throw e;
      }
      await audit(c.get("user"), `${entity}.delete`, entity, id);
      return c.json({ ok: true });
    });
}

export const master = new Hono<AppEnv>()
  .use(authenticate, requireAny(PERMISSIONS.MASTER_MANAGE))
  .get("/settings", async (c) => c.json(await getSettings(db)))
  .put("/settings", zValidator("json", settingsSchema), async (c) => {
    const data = c.req.valid("json");
    await getSettings(db);
    const [row] = await db.update(schema.businessSettings).set(data).where(eq(schema.businessSettings.id, 1)).returning();
    await audit(c.get("user"), "settings.update", "settings", "1", data);
    return c.json(row);
  })
  .route("/categories", crud("category", schema.categories, categorySchema, [asc(schema.categories.sortOrder), asc(schema.categories.name)]))
  .route("/services", crud("service", schema.services, serviceSchema, [asc(schema.services.name)]))
  .route("/resources", crud("resource", schema.resources, resourceSchema, [asc(schema.resources.type), asc(schema.resources.name)]))
  // Schedules: GET all; PUT replaces the whole schedule of one target (business / resource)
  .get("/schedules", async (c) => c.json(await db.select().from(schema.schedules).orderBy(asc(schema.schedules.dayOfWeek), asc(schema.schedules.openTime))))
  .put("/schedules", zValidator("json", scheduleSetSchema), async (c) => {
    const { resourceId, entries } = c.req.valid("json");
    await db.transaction(async (tx) => {
      await tx.delete(schema.schedules).where(
        resourceId ? eq(schema.schedules.resourceId, resourceId) : isNull(schema.schedules.resourceId),
      );
      if (entries.length) await tx.insert(schema.schedules).values(entries.map((e) => ({ ...e, resourceId })));
    });
    await audit(c.get("user"), "schedule.update", "schedule", resourceId, { count: entries.length });
    return c.json({ ok: true });
  });
