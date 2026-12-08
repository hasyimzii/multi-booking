import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { addDays, bookingStatusSchema, createBookingSchema, manualBookingSchema, PERMISSIONS, toZonedDate, zonedToUtc } from "@mb/shared";
import { db, schema, type DB, type Executor } from "../db/client";
import { audit } from "../lib/audit";
import { computeSlots, getSettings } from "../lib/availability";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { authenticate, requireAny, type AppEnv } from "../middleware/auth";

const b = schema.bookings;
export const bookingSelect = {
  id: b.id, startAt: b.startAt, endAt: b.endAt, status: b.status, price: b.price, notes: b.notes,
  serviceId: b.serviceId, serviceName: schema.services.name,
  resourceId: b.resourceId, resourceName: schema.resources.name,
  customerId: b.customerId,
  customerName: sql<string | null>`coalesce(${b.guestName}, ${schema.profiles.fullName}, ${schema.profiles.email})`,
  customerPhone: sql<string | null>`coalesce(${b.guestPhone}, ${schema.profiles.phone})`,
};
export const bookingFrom = () =>
  db.select(bookingSelect).from(b)
    .innerJoin(schema.services, eq(b.serviceId, schema.services.id))
    .leftJoin(schema.resources, eq(b.resourceId, schema.resources.id))
    .leftJoin(schema.profiles, eq(b.customerId, schema.profiles.id));

type Input = z.infer<typeof createBookingSchema>;

/** `ex` lets tests run it inside an outer (rolled-back) transaction; nested calls become savepoints. */
export async function createBooking(
  input: Input,
  who: { customerId: string | null; guestName?: string | null; guestPhone?: string | null; createdBy: string; staff: boolean },
  ex: Executor = db,
) {
  return (ex as DB).transaction(async (tx) => {
    // Serialize booking creation to prevent double booking (MVP; fine for small scale).
    await tx.execute(sql`select pg_advisory_xact_lock(727001)`);
    const settings = await getSettings(tx);
    const start = new Date(input.startAt);
    const date = toZonedDate(start, settings.timezone);
    const { slots, service } = await computeSlots(tx, input.serviceId, date, { ignoreAdvance: who.staff });
    const slot = slots.find((s) => s.startAt === start.toISOString());
    if (!slot) throw conflict("This slot is no longer available, please pick another time");

    let resourceId: string | null = null;
    if (service.resourceType) {
      resourceId = input.resourceId ?? (slot.resourceIds[0] as string);
      if (!slot.resourceIds.includes(resourceId)) throw conflict("Resource is not available at that time");
    }
    const [row] = await tx.insert(b).values({
      customerId: who.customerId, guestName: who.guestName ?? null, guestPhone: who.guestPhone ?? null,
      serviceId: service.id, resourceId, startAt: new Date(slot.startAt), endAt: new Date(slot.endAt),
      status: who.staff || settings.autoConfirm ? "confirmed" : "pending", price: service.price,
      notes: input.notes ?? null, createdBy: who.createdBy,
    }).returning();
    return row;
  });
}

export const bookings = new Hono<AppEnv>()
  .use(authenticate)
  // Customer: own bookings
  .get("/mine", async (c) => {
    const u = c.get("user");
    return c.json(await bookingFrom().where(eq(b.customerId, u.id)).orderBy(desc(b.startAt)));
  })
  .post("/", requireAny(PERMISSIONS.BOOKING_CREATE), zValidator("json", createBookingSchema), async (c) => {
    const u = c.get("user");
    const row = await createBooking(c.req.valid("json"), { customerId: u.id, createdBy: u.id, staff: false });
    await audit(u, "booking.create", "booking", row.id);
    return c.json(row, 201);
  })
  .post("/:id/cancel", async (c) => {
    const u = c.get("user");
    const id = c.req.param("id");
    const [row] = await db.select().from(b).where(eq(b.id, id));
    if (!row) throw notFound();
    const canManage = u.permissions.includes(PERMISSIONS.BOOKING_MANAGE);
    if (row.customerId !== u.id && !canManage) throw forbidden();
    if (!["pending", "confirmed"].includes(row.status)) throw badRequest("Booking cannot be cancelled");
    if (!canManage && row.startAt.getTime() < Date.now()) throw badRequest("Booking is in the past");
    await db.update(b).set({ status: "cancelled" }).where(eq(b.id, id));
    await audit(u, "booking.cancel", "booking", id);
    return c.json({ ok: true });
  })
  // Staff
  .get("/", requireAny(PERMISSIONS.BOOKING_MANAGE, PERMISSIONS.DASHBOARD_VIEW),
    zValidator("query", z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), status: z.string().optional() })),
    async (c) => {
      const { date, status } = c.req.valid("query");
      const settings = await getSettings(db);
      const conds = [];
      if (date) {
        conds.push(gte(b.startAt, zonedToUtc(date, "00:00", settings.timezone)), lt(b.startAt, zonedToUtc(addDays(date, 1), "00:00", settings.timezone)));
      }
      if (status) conds.push(eq(b.status, status));
      return c.json(await bookingFrom().where(and(...conds)).orderBy(asc(b.startAt)).limit(500));
    })
  .post("/manual", requireAny(PERMISSIONS.BOOKING_MANAGE), zValidator("json", manualBookingSchema), async (c) => {
    const u = c.get("user");
    const input = c.req.valid("json");
    const row = await createBooking(input, {
      customerId: input.customerId ?? null, guestName: input.guestName, guestPhone: input.guestPhone, createdBy: u.id, staff: true,
    });
    await audit(u, "booking.create_manual", "booking", row.id, { guest: input.guestName });
    return c.json(row, 201);
  })
  .patch("/:id/status", requireAny(PERMISSIONS.BOOKING_MANAGE), zValidator("json", bookingStatusSchema), async (c) => {
    const u = c.get("user");
    const id = c.req.param("id");
    const { status } = c.req.valid("json");
    const [row] = await db.update(b).set({ status }).where(eq(b.id, id)).returning();
    if (!row) throw notFound();
    await audit(u, "booking.status", "booking", id, { status });
    return c.json(row);
  });
