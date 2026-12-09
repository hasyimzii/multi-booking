import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { ACTIVE_BOOKING_STATUSES, addDays, dayOfWeekOf, toZonedDate, zonedToUtc, type Slot } from "../shared";
import * as schema from "../db/schema";
import type { Executor } from "../db/client";
import { notFound } from "./errors";

export const ACTIVE_STATUSES: string[] = [...ACTIVE_BOOKING_STATUSES];

export async function getSettings(ex: Executor) {
  const [s] = await ex.select().from(schema.businessSettings).limit(1);
  if (s) return s;
  const [created] = await ex.insert(schema.businessSettings).values({ id: 1 }).onConflictDoNothing().returning();
  return created ?? (await ex.select().from(schema.businessSettings).limit(1))[0];
}

/**
 * Compute free slots for one service on one date (business-local time).
 * - If the service needs a resource (resourceType), slots are computed per active resource of that type.
 * - The resource's own schedule is used if present; otherwise it falls back to business hours.
 */
export async function computeSlots(ex: Executor, serviceId: string, date: string, opts: { ignoreAdvance?: boolean } = {}) {
  const settings = await getSettings(ex);
  const [service] = await ex.select().from(schema.services).where(eq(schema.services.id, serviceId));
  if (!service || !service.active) throw notFound("Service not found");

  const tz = settings.timezone;
  const now = Date.now();
  const today = toZonedDate(new Date(now), tz);
  if (!opts.ignoreAdvance && (date < today || date > addDays(today, settings.maxAdvanceDays))) {
    return { slots: [] as Slot[], service, settings };
  }

  const resourceRows = service.resourceType
    ? await ex.select().from(schema.resources).where(and(eq(schema.resources.type, service.resourceType), eq(schema.resources.active, true)))
    : [];
  const resourceIds: (string | null)[] = service.resourceType ? resourceRows.map((r) => r.id) : [null];
  if (resourceIds.length === 0) return { slots: [] as Slot[], service, settings };

  const dow = dayOfWeekOf(date);
  const sched = await ex.select().from(schema.schedules).where(eq(schema.schedules.dayOfWeek, dow));

  const durMs = service.durationMin * 60_000;
  const winStart = zonedToUtc(date, "00:00", tz);
  const winEnd = new Date(zonedToUtc(addDays(date, 1), "00:00", tz).getTime() + durMs);

  const realIds = resourceIds.filter((x): x is string => !!x);
  const busy = realIds.length
    ? await ex.select({ resourceId: schema.bookings.resourceId, startAt: schema.bookings.startAt, endAt: schema.bookings.endAt })
        .from(schema.bookings)
        .where(and(inArray(schema.bookings.resourceId, realIds), inArray(schema.bookings.status, ACTIVE_STATUSES),
          lt(schema.bookings.startAt, winEnd), gt(schema.bookings.endAt, winStart)))
    : [];

  const slots = buildSlots({ durationMin: service.durationMin, settings, date, now, ignoreAdvance: opts.ignoreAdvance, resourceIds, schedules: sched, busy });
  return { slots, service, settings };
}

export interface BuildSlotsInput {
  durationMin: number;
  settings: { timezone: string; slotIntervalMin: number; minAdvanceMin: number };
  date: string;                     // YYYY-MM-DD in the business timezone
  now: number;                      // epoch ms
  ignoreAdvance?: boolean;
  resourceIds: (string | null)[];   // [null] = the service needs no resource
  schedules: { resourceId: string | null; openTime: string; closeTime: string }[]; // rows for this weekday only
  busy: { resourceId: string | null; startAt: Date; endAt: Date }[];               // active bookings overlapping the day
}

/** Pure slot generation (no DB): slot start -> the resources that are free for the whole duration. */
export function buildSlots({ durationMin, settings, date, now, ignoreAdvance, resourceIds, schedules, busy }: BuildSlotsInput): Slot[] {
  const tz = settings.timezone;
  const byResource = new Map<string | null, typeof schedules>();
  for (const s of schedules) byResource.set(s.resourceId, [...(byResource.get(s.resourceId) ?? []), s]);
  const businessHours = byResource.get(null) ?? [];
  const durMs = durationMin * 60_000;

  const step = settings.slotIntervalMin * 60_000;
  const earliest = ignoreAdvance ? 0 : now + settings.minAdvanceMin * 60_000;
  const map = new Map<number, (string | null)[]>();

  for (const rid of resourceIds) {
    const hours = (rid && byResource.get(rid)) || businessHours;
    for (const h of hours) {
      const open = zonedToUtc(date, h.openTime.slice(0, 5), tz).getTime();
      const close = zonedToUtc(date, h.closeTime.slice(0, 5), tz).getTime();
      for (let t = open; t + durMs <= close; t += step) {
        if (t < earliest) continue;
        if (rid && busy.some((b) => b.resourceId === rid && b.startAt.getTime() < t + durMs && b.endAt.getTime() > t)) continue;
        map.set(t, [...(map.get(t) ?? []), rid]);
      }
    }
  }

  const slots: Slot[] = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([t, ids]) => ({
    startAt: new Date(t).toISOString(), endAt: new Date(t + durMs).toISOString(), resourceIds: ids,
  }));
  return slots;
}
