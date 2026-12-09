/**
 * CLI seeder.
 *   bun run db:seed                      roles + settings (+ demo accounts outside production)
 *   bun run db:seed -- --demo            ... plus demo data for EVERY table, only if the catalog is empty
 *   bun run db:seed -- --demo --reset    ... wipes bookings/logs/catalog first, then refills (what a cron job would do)
 */
import { DEFAULT_ROLES, DEMO_ACCOUNTS } from "../shared";
import { supabaseAdmin } from "../lib/supabase";
import { db, schema } from "./client";
import { seedCore, seedDemoData } from "./demo-data";

await seedCore(db, DEFAULT_ROLES);

// Demo accounts (created in Supabase Auth + profiles). Idempotent. Skipped in production.
// Real accounts are managed in the Supabase Dashboard (Authentication -> Users).
// The one-click demo login does not use this password (see routes/demo.ts); it only matters for manual sign-in.
const password = process.env.SEED_PASSWORD;
if (process.env.NODE_ENV === "production") {
  console.log("NODE_ENV=production: skipping demo accounts");
} else {
  const roleRows = await db.select().from(schema.roles);
  for (const a of DEMO_ACCOUNTS) {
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
  for (const a of DEMO_ACCOUNTS) console.log(`  ${a.role.padEnd(8)} ${a.email}`);
}

if (process.argv.includes("--demo")) {
  const reset = process.argv.includes("--reset");
  const r = await seedDemoData(db, { reset });
  console.log(r.skipped ? "Demo data skipped: catalog is not empty (use --reset to wipe and refill)" : `Demo data ready ${JSON.stringify(r.counts)}`);
}
console.log("Seed complete");
process.exit(0);
