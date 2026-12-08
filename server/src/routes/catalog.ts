import { zValidator } from "@hono/zod-validator";
import { asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { availabilityQuerySchema } from "@mb/shared";
import { db, schema } from "../db/client";
import { computeSlots, getSettings } from "../lib/availability";

export const catalog = new Hono()
  // Public: business info + active categories + active services
  .get("/", async (c) => {
    const [settings, categories, services] = await Promise.all([
      getSettings(db),
      db.select().from(schema.categories).where(eq(schema.categories.active, true)).orderBy(asc(schema.categories.sortOrder), asc(schema.categories.name)),
      db.select().from(schema.services).where(eq(schema.services.active, true)).orderBy(asc(schema.services.name)),
    ]);
    return c.json({ settings, categories, services });
  })
  .get("/availability", zValidator("query", availabilityQuerySchema), async (c) => {
    const { serviceId, date } = c.req.valid("query");
    const { slots } = await computeSlots(db, serviceId, date);
    return c.json({ slots: slots.map((s) => ({ startAt: s.startAt, endAt: s.endAt, resourceIds: s.resourceIds })) });
  });
