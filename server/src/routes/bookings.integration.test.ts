/**
 * Integration tests for booking creation against the REAL database (the one in server/.env).
 *
 * Safety: every test runs inside ONE outer transaction that is always rolled back, so nothing is
 * persisted (createBooking's own transaction becomes a savepoint). The last test double-checks that.
 * Skipped automatically when the database env vars are missing.
 *
 * Not covered: truly concurrent requests (the advisory lock). A single connection inside one
 * transaction cannot race itself; these tests cover the conflict-detection logic that the lock protects.
 */
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { eq, like } from "drizzle-orm";
import { addDays, toZonedDate, zonedToUtc } from "@mb/shared";
import type { Tx } from "../db/client";

setDefaultTimeout(60_000);

const enabled = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].every((k) => !!process.env[k]);
const { db, schema } = enabled ? await import("../db/client") : ({} as typeof import("../db/client"));
const { createBooking } = enabled ? await import("./bookings") : ({} as typeof import("./bookings"));
const { getSettings } = enabled ? await import("../lib/availability") : ({} as typeof import("../lib/availability"));

const TZ = "Asia/Jakarta";
const FIXED_DATE = "2030-01-08"; // far future; staff bookings ignore advance-notice rules
const at = (hhmm: string, date = FIXED_DATE) => zonedToUtc(date, hhmm, TZ).toISOString();
const PREFIX = "itest-";

class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  try {
    await db.transaction(async (tx) => { await fn(tx); throw new Rollback(); });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e; // real failures (incl. failed expect) propagate
  }
}

/** Deterministic world: known settings, 09:00-17:00 every day, one service, N resources, one acting profile. */
async function world(tx: Tx, opts: { resources?: number; durationMin?: number; autoConfirm?: boolean } = {}) {
  const { resources: n = 1, durationMin = 60, autoConfirm = true } = opts;
  const tag = `${PREFIX}${crypto.randomUUID().slice(0, 8)}`;
  await getSettings(tx); // ensures row id=1 exists
  await tx.update(schema.businessSettings)
    .set({ timezone: TZ, slotIntervalMin: 30, minAdvanceMin: 0, maxAdvanceDays: 365, autoConfirm }).where(eq(schema.businessSettings.id, 1));
  await tx.delete(schema.schedules);
  await tx.insert(schema.schedules).values(Array.from({ length: 7 }, (_, d) => ({ resourceId: null, dayOfWeek: d, openTime: "09:00", closeTime: "17:00" })));
  const [cat] = await tx.insert(schema.categories).values({ name: tag }).returning();
  const [service] = await tx.insert(schema.services).values({ categoryId: cat.id, name: tag, durationMin, price: 75000, resourceType: tag }).returning();
  const res = await tx.insert(schema.resources).values(Array.from({ length: n }, (_, i) => ({ name: `${tag}-${i}`, type: tag }))).returning();
  const [role] = await tx.insert(schema.roles).values({ name: tag, permissions: [] }).returning();
  const [actor] = await tx.insert(schema.profiles).values({ id: crypto.randomUUID(), email: `${tag}@example.test`, roleId: role.id }).returning();
  const staff = { customerId: null, guestName: "Walk-in", createdBy: actor.id, staff: true };
  const customer = { customerId: actor.id, createdBy: actor.id, staff: false };
  const input = (startAt: string, resourceId: string | null = null) => ({ serviceId: service.id, startAt, resourceId, notes: null });
  return { service, resources: res, staff, customer, input };
}

describe.skipIf(!enabled)("createBooking (integration)", () => {
  test("books a free slot: confirmed, resource auto-assigned, price and end time from the service", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      const row = await createBooking(w.input(at("10:00")), w.staff, tx);
      expect(row.status).toBe("confirmed");
      expect(row.resourceId).toBe(w.resources[0].id);
      expect(row.price).toBe(75000);
      expect(row.startAt.toISOString()).toBe(at("10:00"));
      expect(row.endAt.toISOString()).toBe(at("11:00"));
    });
  });

  test("the same slot cannot be booked twice when there is only one resource (409)", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      await createBooking(w.input(at("10:00")), w.staff, tx);
      await expect(createBooking(w.input(at("10:00")), w.staff, tx)).rejects.toMatchObject({ status: 409 });
    });
  });

  test("with two resources, two bookings fit in the same slot on different resources; the third is rejected", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx, { resources: 2 });
      const a = await createBooking(w.input(at("10:00")), w.staff, tx);
      const b = await createBooking(w.input(at("10:00")), w.staff, tx);
      expect(a.resourceId).not.toBe(b.resourceId);
      expect(new Set([a.resourceId, b.resourceId])).toEqual(new Set(w.resources.map((r) => r.id)));
      await expect(createBooking(w.input(at("10:00")), w.staff, tx)).rejects.toMatchObject({ status: 409 });
    });
  });

  test("overlapping slots are rejected, but a booking that starts exactly when another ends is allowed", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx); // 60-minute service
      await createBooking(w.input(at("10:00")), w.staff, tx); // occupies 10:00-11:00
      await expect(createBooking(w.input(at("10:30")), w.staff, tx)).rejects.toMatchObject({ status: 409 }); // overlaps
      await expect(createBooking(w.input(at("09:30")), w.staff, tx)).rejects.toMatchObject({ status: 409 }); // overlaps from the other side
      const next = await createBooking(w.input(at("11:00")), w.staff, tx); // touches the end: fine
      expect(next.startAt.toISOString()).toBe(at("11:00"));
      const before = await createBooking(w.input(at("09:00")), w.staff, tx); // ends at 10:00: fine
      expect(before.endAt.toISOString()).toBe(at("10:00"));
    });
  });

  test("a cancelled booking frees its slot", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      const first = await createBooking(w.input(at("10:00")), w.staff, tx);
      await tx.update(schema.bookings).set({ status: "cancelled" }).where(eq(schema.bookings.id, first.id));
      const again = await createBooking(w.input(at("10:00")), w.staff, tx);
      expect(again.id).not.toBe(first.id);
    });
  });

  test("choosing a specific resource that is busy is rejected, while the free one is accepted", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx, { resources: 2 });
      const [r1, r2] = w.resources;
      await createBooking(w.input(at("10:00"), r1.id), w.staff, tx);
      await expect(createBooking(w.input(at("10:00"), r1.id), w.staff, tx)).rejects.toMatchObject({ status: 409 });
      const ok = await createBooking(w.input(at("10:00"), r2.id), w.staff, tx);
      expect(ok.resourceId).toBe(r2.id);
    });
  });

  test("outside opening hours is rejected (08:30 is before 09:00; 16:30 would end after 17:00)", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      await expect(createBooking(w.input(at("08:30")), w.staff, tx)).rejects.toMatchObject({ status: 409 });
      await expect(createBooking(w.input(at("16:30")), w.staff, tx)).rejects.toMatchObject({ status: 409 });
      const last = await createBooking(w.input(at("16:00")), w.staff, tx); // 16:00-17:00 fits exactly
      expect(last.endAt.toISOString()).toBe(at("17:00"));
    });
  });

  test("customers: can book tomorrow, cannot book in the past; staff bypass advance-notice rules", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      const today = toZonedDate(new Date(), TZ);
      const row = await createBooking(w.input(at("10:00", addDays(today, 1))), w.customer, tx);
      expect(row.customerId).toBe(w.customer.customerId);
      await expect(createBooking(w.input(at("10:00", addDays(today, -1))), w.customer, tx)).rejects.toMatchObject({ status: 409 });
      const past = await createBooking(w.input(at("10:00", addDays(today, -1))), w.staff, tx); // staff may record past bookings
      expect(past.status).toBe("confirmed");
    });
  });

  test("auto-confirm off: customer bookings start as pending, staff bookings are always confirmed", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx, { resources: 2, autoConfirm: false });
      const tomorrow = addDays(toZonedDate(new Date(), TZ), 1);
      expect((await createBooking(w.input(at("10:00", tomorrow)), w.customer, tx)).status).toBe("pending");
      expect((await createBooking(w.input(at("10:00", tomorrow)), w.staff, tx)).status).toBe("confirmed");
    });
  });

  test("an unknown service is a 404", async () => {
    await inRollback(async (tx) => {
      const w = await world(tx);
      const bad = { serviceId: crypto.randomUUID(), startAt: at("10:00"), resourceId: null, notes: null };
      await expect(createBooking(bad, w.staff, tx)).rejects.toMatchObject({ status: 404 });
    });
  });
});

afterAll(async () => {
  if (!enabled) return;
  // Safety net: the rolled-back fixtures must not have leaked into the real database.
  const leaked = await db.select().from(schema.categories).where(like(schema.categories.name, `${PREFIX}%`));
  expect(leaked.length).toBe(0);
});
