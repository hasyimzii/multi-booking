import { zValidator } from "@hono/zod-validator";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { ALL_PERMISSIONS, PERMISSIONS, roleSchema, userCreateSchema, userUpdateSchema } from "../shared";
import { db, schema } from "../db/client";
import { audit } from "../lib/audit";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { supabaseAdmin } from "../lib/supabase";
import { authenticate, notInDemo, requireAny, type AppEnv } from "../middleware/auth";

const P = PERMISSIONS;

export const admin = new Hono<AppEnv>()
  .use(authenticate)
  .get("/permissions", requireAny(P.ROLE_MANAGE, P.USER_MANAGE), (c) => c.json(ALL_PERMISSIONS))

  // ---------- Roles ----------
  .get("/roles", requireAny(P.ROLE_MANAGE, P.USER_MANAGE), async (c) => {
    const rows = await db.select({
      id: schema.roles.id, name: schema.roles.name, description: schema.roles.description,
      permissions: schema.roles.permissions, isSystem: schema.roles.isSystem,
      userCount: sql<number>`(select count(*)::int from ${schema.profiles} where ${schema.profiles.roleId} = ${schema.roles.id})`,
    }).from(schema.roles).orderBy(schema.roles.name);
    return c.json(rows);
  })
  .post("/roles", requireAny(P.ROLE_MANAGE), notInDemo, zValidator("json", roleSchema), async (c) => {
    const [row] = await db.insert(schema.roles).values(c.req.valid("json")).onConflictDoNothing().returning();
    if (!row) throw conflict("Role name is already taken");
    await audit(c.get("user"), "role.create", "role", row.id, row);
    return c.json(row, 201);
  })
  .put("/roles/:id", requireAny(P.ROLE_MANAGE), notInDemo, zValidator("json", roleSchema), async (c) => {
    const id = c.req.param("id");
    const data = c.req.valid("json");
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.id, id));
    if (!role) throw notFound();
    // System roles keep their name; the admin role always has all permissions
    if (role.isSystem && data.name !== role.name) throw badRequest("System role name cannot be changed");
    if (role.name === "admin") throw forbidden("The admin role cannot be modified");
    const [row] = await db.update(schema.roles).set(data).where(eq(schema.roles.id, id)).returning();
    await audit(c.get("user"), "role.update", "role", id, data);
    return c.json(row);
  })
  .delete("/roles/:id", requireAny(P.ROLE_MANAGE), notInDemo, async (c) => {
    const id = c.req.param("id");
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.id, id));
    if (!role) throw notFound();
    if (role.isSystem) throw badRequest("System roles cannot be deleted");
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.profiles).where(eq(schema.profiles.roleId, id));
    if (n > 0) throw conflict("Role is still assigned to users");
    await db.delete(schema.roles).where(eq(schema.roles.id, id));
    await audit(c.get("user"), "role.delete", "role", id, { name: role.name });
    return c.json({ ok: true });
  })

  // ---------- Users (NOTE: the web client does not call the write endpoints; its User Management page is a simulation) ----------
  .get("/users", requireAny(P.USER_MANAGE), zValidator("query", z.object({ q: z.string().optional() })), async (c) => {
    const { q } = c.req.valid("query");
    const rows = await db.select({
      id: schema.profiles.id, email: schema.profiles.email, fullName: schema.profiles.fullName, phone: schema.profiles.phone,
      roleId: schema.profiles.roleId, roleName: schema.roles.name, active: schema.profiles.active, createdAt: schema.profiles.createdAt,
    }).from(schema.profiles).innerJoin(schema.roles, eq(schema.profiles.roleId, schema.roles.id))
      .where(q ? ilike(schema.profiles.email, `%${q}%`) : undefined)
      .orderBy(desc(schema.profiles.createdAt)).limit(200);
    return c.json(rows);
  })

  .post("/users", requireAny(P.USER_MANAGE), notInDemo, zValidator("json", userCreateSchema), async (c) => {
    const input = c.req.valid("json");
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: input.email, password: input.password, email_confirm: true, user_metadata: { full_name: input.fullName },
    });
    if (error || !data.user) throw badRequest(error?.message ?? "Failed to create user");
    await db.insert(schema.profiles).values({
      id: data.user.id, email: input.email.toLowerCase(), fullName: input.fullName, phone: input.phone, roleId: input.roleId,
    });
    await audit(c.get("user"), "user.create", "user", data.user.id, { email: input.email, roleId: input.roleId });
    return c.json({ id: data.user.id }, 201);
  })
  .put("/users/:id", requireAny(P.USER_MANAGE), notInDemo, zValidator("json", userUpdateSchema), async (c) => {
    const id = c.req.param("id");
    const me = c.get("user");
    const data = c.req.valid("json");
    if (id === me.id && (!data.active || data.roleId !== me.roleId)) throw badRequest("You cannot deactivate or change the role of your own account");
    const [row] = await db.update(schema.profiles).set(data).where(eq(schema.profiles.id, id)).returning();
    if (!row) throw notFound();
    await audit(me, "user.update", "user", id, data);
    return c.json(row);
  })

  // ---------- Logs ----------
  .get("/logs", requireAny(P.LOG_VIEW), zValidator("query", z.object({
    entity: z.string().optional(), action: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50), offset: z.coerce.number().int().min(0).default(0),
  })), async (c) => {
    const { entity, action, limit, offset } = c.req.valid("query");
    const rows = await db.select().from(schema.auditLogs)
      .where(and(entity ? eq(schema.auditLogs.entity, entity) : undefined, action ? ilike(schema.auditLogs.action, `${action}%`) : undefined))
      .orderBy(desc(schema.auditLogs.createdAt)).limit(limit).offset(offset);
    return c.json(rows);
  });
