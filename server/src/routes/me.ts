import { zValidator } from "@hono/zod-validator";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { profileUpdateSchema } from "../shared";
import { db, schema } from "../db/client";
import { authenticate, isDemoUser, type AppEnv } from "../middleware/auth";

export const me = new Hono<AppEnv>()
  .use(authenticate)
  .get("/", (c) => c.json({ ...c.get("user"), isDemo: isDemoUser(c.get("user")) }))
  .put("/", zValidator("json", profileUpdateSchema), async (c) => {
    const u = c.get("user");
    await db.update(schema.profiles).set(c.req.valid("json")).where(eq(schema.profiles.id, u.id));
    return c.json({ ok: true });
  });
