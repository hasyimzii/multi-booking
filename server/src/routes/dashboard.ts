import { and, asc, desc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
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

    // Chart data: bookings per local day (last 7 days incl. today) and top services (last 30 days).
    // Cancelled bookings are excluded; revenue counts confirmed + completed only.
    const dailyFrom = zonedToUtc(addDays(today, -6), "00:00", tz);
    const topFrom = zonedToUtc(addDays(today, -29), "00:00", tz);
    const localDay = sql<string>`to_char(${b.startAt} at time zone ${tz}, 'YYYY-MM-DD')`;
    const revenueExpr = sql<number>`coalesce(sum(case when ${b.status} in ('confirmed','completed') then ${b.price} else 0 end),0)::int`;
    const [dailyRows, topRows] = await Promise.all([
      db.select({ date: localDay, count: sql<number>`count(*)::int`, revenue: revenueExpr })
        .from(b).where(and(gte(b.startAt, dailyFrom), lt(b.startAt, dayEnd), ne(b.status, "cancelled"))).groupBy(sql`1`),
      db.select({ name: schema.services.name, count: sql<number>`count(*)::int`, revenue: revenueExpr })
        .from(b).innerJoin(schema.services, eq(b.serviceId, schema.services.id))
        .where(and(gte(b.startAt, topFrom), lt(b.startAt, dayEnd), ne(b.status, "cancelled")))
        .groupBy(schema.services.id, schema.services.name)
        .orderBy(desc(sql`count(*)`), desc(revenueExpr)).limit(5),
    ]);
    const byDay = new Map(dailyRows.map((r) => [r.date, r]));
    const daily = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { date, count: byDay.get(date)?.count ?? 0, revenue: byDay.get(date)?.revenue ?? 0 };
    });

    return c.json({ date: today, todayTotal, todayRevenue, weekTotal, pendingTotal, byStatus, upcoming, daily, topServices: topRows });
  });
