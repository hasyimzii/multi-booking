import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { Hono } from "hono";
import { addDays, PERMISSIONS, toZonedDate, zonedToUtc } from "@mb/shared";
import { db, schema } from "../db/client";
import { getSettings } from "../lib/availability";
import { authenticate, requireAny, type AppEnv } from "../middleware/auth";
import { bookingFrom } from "./bookings";

const b = schema.bookings;

export const dashboard = new Hono<AppEnv>()
  .use(authenticate, requireAny(PERMISSIONS.DASHBOARD_VIEW))
  .get("/", async (c) => {
    const tz = (await getSettings(db)).timezone;
    const today = toZonedDate(new Date(), tz);
    const dayStart = zonedToUtc(today, "00:00", tz);
    const dayEnd = zonedToUtc(addDays(today, 1), "00:00", tz);
    const weekEnd = zonedToUtc(addDays(today, 7), "00:00", tz);

    const todayRows = await db.select({ status: b.status, n: sql<number>`count(*)::int`, revenue: sql<number>`coalesce(sum(${b.price}),0)::int` })
      .from(b).where(and(gte(b.startAt, dayStart), lt(b.startAt, dayEnd))).groupBy(b.status);
    const byStatus: Record<string, number> = {};
    let todayTotal = 0, todayRevenue = 0;
    for (const r of todayRows) {
      byStatus[r.status] = r.n;
      if (r.status !== "cancelled") todayTotal += r.n;
      if (r.status === "confirmed" || r.status === "completed") todayRevenue += r.revenue;
    }
    const [{ n: weekTotal }] = await db.select({ n: sql<number>`count(*)::int` }).from(b)
      .where(and(gte(b.startAt, dayStart), lt(b.startAt, weekEnd), inArray(b.status, ["pending", "confirmed"])));
    const [{ n: pendingTotal }] = await db.select({ n: sql<number>`count(*)::int` }).from(b)
      .where(and(eq(b.status, "pending"), gte(b.startAt, dayStart)));
    const upcoming = await bookingFrom()
      .where(and(gte(b.endAt, new Date()), lt(b.startAt, dayEnd), inArray(b.status, ["pending", "confirmed"])))
      .orderBy(asc(b.startAt)).limit(20);

    return c.json({ date: today, todayTotal, todayRevenue, weekTotal, pendingTotal, byStatus, upcoming });
  });
