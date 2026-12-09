/**
 * Integration test for the demo seeder against the REAL database (the one in server/.env).
 *
 * Safety: everything runs inside ONE outer transaction that is always rolled back, including the
 * seeder's own wipe ("reset"), so the real data is untouched. The last test double-checks the row counts.
 * Skipped automatically when the database env vars are missing.
 */
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { sql } from "drizzle-orm";
import { DEFAULT_ROLES, DEMO_ACCOUNTS, formatTime, dayOfWeekOf, toZonedDate } from "../shared";
import type { Tx } from "./client";

setDefaultTimeout(120_000);

const enabled = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].every((k) => !!process.env[k]);
const { db, schema } = enabled ? await import("./client") : ({} as typeof import("./client"));
const { seedCore, seedDemoData } = enabled ? await import("./demo-data") : ({} as typeof import("./demo-data"));

const TZ = "Asia/Jakarta";
const TABLES = ["roles", "profiles", "business_settings", "categories", "services", "resources", "schedules", "bookings", "audit_logs"];

class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  try {
    await db.transaction(async (tx) => { await fn(tx); throw new Rollback(); });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  }
}

async function counts(ex: Tx | typeof db) {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = (await ex.execute<{ n: number }>(sql.raw(`select count(*)::int as n from ${t}`)))[0].n;
  return out;
}

/** Hermetic start: roles + the four demo profiles exist, but no bookings/logs/catalog. */
async function freshWorld(tx: Tx) {
  await tx.delete(schema.bookings);
  await tx.delete(schema.auditLogs);
  await tx.delete(schema.profiles);
  await seedCore(tx, DEFAULT_ROLES);
  const roles = await tx.select().from(schema.roles);
  const ids: Record<string, string> = {};
  for (const a of DEMO_ACCOUNTS) {
    ids[a.email] = crypto.randomUUID();
    await tx.insert(schema.profiles).values({ id: ids[a.email], email: a.email, fullName: a.fullName, roleId: roles.find((r) => r.name === a.role)!.id });
  }
  return ids;
}

const before = enabled ? await counts(db) : {};

describe.skipIf(!enabled)("seedDemoData (integration, rolled back)", () => {
  test("fills every table", async () => {
    await inRollback(async (tx) => {
      await freshWorld(tx);
      const r = await seedDemoData(tx, { reset: true });
      expect(r.skipped).toBe(false);
      const c = await counts(tx);
      for (const t of TABLES) expect(c[t], `${t} is empty`).toBeGreaterThan(0);
      expect(c.bookings).toBeGreaterThanOrEqual(60);
    });
  });

  test("without reset it skips when the catalog is not empty, with reset it is deterministic", async () => {
    await inRollback(async (tx) => {
      await freshWorld(tx);
      const now = Date.now();
      const first = await seedDemoData(tx, { reset: true, now });
      expect((await seedDemoData(tx, { now })).skipped).toBe(true);
      const second = await seedDemoData(tx, { reset: true, now });
      expect(second.counts).toEqual(first.counts); // a reset (cron) refills to the same shape
    });
  });

  test("bookings are valid: active service and resource of the right type, in opening hours, never overlapping", async () => {
    await inRollback(async (tx) => {
      await freshWorld(tx);
      await seedDemoData(tx, { reset: true });
      const services = await tx.select().from(schema.services);
      const resources = await tx.select().from(schema.resources);
      const schedules = await tx.select().from(schema.schedules);
      const bookings = await tx.select().from(schema.bookings);

      for (const b of bookings) {
        const svc = services.find((s) => s.id === b.serviceId)!;
        expect(svc.active, `inactive service ${svc.name}`).toBe(true);
        expect(b.price).toBe(svc.price);
        expect(b.endAt.getTime() - b.startAt.getTime()).toBe(svc.durationMin * 60_000);
        if (svc.resourceType) {
          const res = resources.find((r) => r.id === b.resourceId)!;
          expect(res.type).toBe(svc.resourceType);
          expect(res.active, `inactive resource ${res.name}`).toBe(true);
        } else {
          expect(b.resourceId).toBeNull();
        }
        // inside the applicable opening hours (resource's own schedule, else business hours)
        const day = dayOfWeekOf(toZonedDate(b.startAt, TZ));
        const own = schedules.filter((s) => s.resourceId === b.resourceId && s.dayOfWeek === day);
        const hours = b.resourceId && schedules.some((s) => s.resourceId === b.resourceId) ? own : schedules.filter((s) => s.resourceId === null && s.dayOfWeek === day);
        expect(hours.length, `no hours for booking ${b.id}`).toBeGreaterThan(0);
        const start = formatTime(b.startAt, TZ), end = formatTime(b.endAt, TZ);
        expect(hours.some((h) => start >= h.openTime.slice(0, 5) && end <= h.closeTime.slice(0, 5)), `${start}-${end} outside hours`).toBe(true);
      }

      const live = bookings.filter((b) => b.status !== "cancelled" && b.resourceId);
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        if (live[i].resourceId !== live[j].resourceId) continue;
        const overlap = live[i].startAt < live[j].endAt && live[j].startAt < live[i].endAt;
        expect(overlap, `overlap on resource ${live[i].resourceId}`).toBe(false);
      }
    });
  });

  test("looks alive: all statuses, two weeks of history, customers have past and upcoming bookings", async () => {
    await inRollback(async (tx) => {
      const ids = await freshWorld(tx);
      const now = Date.now();
      await seedDemoData(tx, { reset: true, now });
      const bookings = await tx.select().from(schema.bookings);

      expect(new Set(bookings.map((b) => b.status))).toEqual(new Set(["pending", "confirmed", "completed", "cancelled", "no_show"]));
      for (const b of bookings) {
        if (b.endAt.getTime() <= now) expect(["completed", "cancelled", "no_show"]).toContain(b.status);
        if (b.startAt.getTime() > now) expect(["pending", "confirmed", "cancelled"]).toContain(b.status);
      }
      expect(new Set(bookings.map((b) => toZonedDate(b.startAt, TZ))).size).toBeGreaterThanOrEqual(14);

      for (const email of ["customer1@example.com", "customer2@example.com"]) {
        const mine = bookings.filter((b) => b.customerId === ids[email]);
        expect(mine.some((b) => b.endAt.getTime() <= now), `${email} has no history`).toBe(true);
        expect(mine.some((b) => b.startAt.getTime() > now && b.status !== "cancelled"), `${email} has nothing upcoming`).toBe(true);
      }
      expect(bookings.some((b) => b.customerId === null && b.guestName), "no walk-in bookings").toBe(true);
    });
  });

  test("keeps the inactive examples: an inactive category, service and resource", async () => {
    await inRollback(async (tx) => {
      await freshWorld(tx);
      await seedDemoData(tx, { reset: true });
      expect((await tx.select().from(schema.categories)).some((c) => !c.active)).toBe(true);
      expect((await tx.select().from(schema.services)).some((s) => !s.active)).toBe(true);
      expect((await tx.select().from(schema.resources)).some((r) => !r.active)).toBe(true);
    });
  });
});

afterAll(async () => {
  if (!enabled) return;
  // Safety net: the seeder's wipe and fill must not have leaked into the real database.
  expect(await counts(db)).toEqual(before);
});
