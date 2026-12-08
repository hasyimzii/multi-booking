import { eq } from "drizzle-orm";
import { DEFAULT_ROLES } from "@mb/shared";
import { supabaseAdmin } from "../lib/supabase";
import { db, schema } from "./client";

// Idempotent: safe to run repeatedly.
for (const r of DEFAULT_ROLES) {
  await db.insert(schema.roles).values(r)
    .onConflictDoUpdate({ target: schema.roles.name, set: r.isSystem ? { permissions: r.permissions, isSystem: true } : { description: r.description } });
}
await db.insert(schema.businessSettings).values({ id: 1, name: "My Business" }).onConflictDoNothing();

// Demo accounts (created in Supabase Auth + profiles). Idempotent. Skipped in production.
// Real accounts are managed in the Supabase Dashboard (Authentication -> Users).
const password = process.env.SEED_PASSWORD;
const accounts = [
  { email: "admin@example.com", fullName: "Admin Demo", role: "admin" },
  { email: "staff@example.com", fullName: "Staff Demo", role: "staff" },
  { email: "customer1@example.com", fullName: "Customer One", role: "customer" },
  { email: "customer2@example.com", fullName: "Customer Two", role: "customer" },
];
if (process.env.NODE_ENV === "production") {
  console.log("NODE_ENV=production: skipping demo accounts");
} else {
  const roleRows = await db.select().from(schema.roles);
  for (const a of accounts) {
    const roleId = roleRows.find((r) => r.name === a.role)!.id;
    let id: string | undefined;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: a.email, password, email_confirm: true, user_metadata: { full_name: a.fullName },
    });
    if (created.data.user) id = created.data.user.id;
    else {
      const list = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      id = list.data.users.find((u) => u.email === a.email)?.id;
      if (!id) throw new Error(`Cannot create or find ${a.email}: ${created.error?.message}`);
    }
    await db.insert(schema.profiles).values({ id, email: a.email, fullName: a.fullName, roleId })
      .onConflictDoUpdate({ target: schema.profiles.id, set: { roleId, fullName: a.fullName, active: true } });
  }
  console.log(`Demo accounts ready (password: ${password}):`);
  for (const a of accounts) console.log(`  ${a.role.padEnd(8)} ${a.email}`);
}

const demo = process.argv.includes("--demo");
if (demo) {
  const existing = await db.select().from(schema.categories).limit(1);
  if (existing.length === 0) {
    const [cat] = await db.insert(schema.categories).values([{ name: "Care", sortOrder: 1 }, { name: "Rooms", sortOrder: 2 }]).returning();
    const [room] = await db.select().from(schema.categories).where(eq(schema.categories.name, "Rooms"));
    await db.insert(schema.services).values([
      { categoryId: cat.id, name: "Haircut", durationMin: 45, price: 50000, resourceType: "chair", description: "Cut + wash" },
      { categoryId: cat.id, name: "Creambath", durationMin: 60, price: 120000, resourceType: "chair" },
      { categoryId: room.id, name: "Karaoke 2 Hours", durationMin: 120, price: 250000, resourceType: "room", description: "Karaoke room" },
    ]);
    await db.insert(schema.resources).values([
      { name: "Chair 1", type: "chair" }, { name: "Chair 2", type: "chair" },
      { name: "Room A", type: "room", capacity: 6 }, { name: "Room B", type: "room", capacity: 10 },
    ]);
    await db.insert(schema.schedules).values(
      Array.from({ length: 7 }, (_, d) => ({ resourceId: null, dayOfWeek: d, openTime: "10:00", closeTime: "21:00" })),
    );
  }
}
console.log("Seed complete", demo ? "(+demo data)" : "");
process.exit(0);
