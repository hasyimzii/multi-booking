import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { db, schema } from "../db/client";
import { adminEmails, env } from "../env";
import { forbidden, unauthorized } from "../lib/errors";
import { supabaseAdmin } from "../lib/supabase";
import { ADMIN_ROLE, CUSTOMER_ROLE, isDemoEmail, type Permission } from "../shared";

export interface AuthUser {
  id: string; email: string; fullName: string | null; phone: string | null;
  roleId: string; roleName: string; permissions: string[];
}
export type AppEnv = { Variables: { user: AuthUser } };

async function loadUser(id: string): Promise<AuthUser | null> {
  const [row] = await db
    .select({
      id: schema.profiles.id, email: schema.profiles.email, fullName: schema.profiles.fullName, phone: schema.profiles.phone,
      active: schema.profiles.active, roleId: schema.roles.id, roleName: schema.roles.name, permissions: schema.roles.permissions,
    })
    .from(schema.profiles).innerJoin(schema.roles, eq(schema.profiles.roleId, schema.roles.id))
    .where(eq(schema.profiles.id, id));
  if (!row) return null;
  if (!row.active) throw forbidden("Account is deactivated");
  const { active: _a, ...user } = row;
  return user;
}

/** Verify the Supabase JWT; auto-provision a profile on first login. */
export const authenticate = createMiddleware<AppEnv>(async (c, next) => {
  const token = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw unauthorized();
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) throw unauthorized("Invalid token");
  const authUser = data.user;

  let user = await loadUser(authUser.id);
  if (!user) {
    const email = (authUser.email ?? "").toLowerCase();
    const roleName = adminEmails.includes(email) ? ADMIN_ROLE : CUSTOMER_ROLE;
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.name, roleName));
    if (!role) throw forbidden("Default roles are not seeded. Run: bun run db:seed");
    await db.insert(schema.profiles).values({
      id: authUser.id, email, roleId: role.id,
      fullName: (authUser.user_metadata?.full_name as string | undefined) ?? null,
    }).onConflictDoNothing();
    user = await loadUser(authUser.id);
  }
  if (!user) throw unauthorized();
  c.set("user", user);
  await next();
});

/** True for the shared demo accounts while DEMO_MODE is on. */
export const isDemoUser = (u: Pick<AuthUser, "email">) => env.DEMO_MODE && isDemoEmail(u.email);

/** Rejects the shared demo accounts, so visitors cannot wreck roles/users for everyone else. */
export const notInDemo = createMiddleware<AppEnv>(async (c, next) => {
  if (isDemoUser(c.get("user"))) throw forbidden("Disabled in the demo");
  await next();
});

/** Requires ANY of the given permissions. */
export const requireAny = (...perms: Permission[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const u = c.get("user");
    if (!perms.some((p) => u.permissions.includes(p))) throw forbidden("You don't have permission");
    await next();
  });
