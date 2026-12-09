/**
 * Demo data for EVERY table, so a fresh deployment never looks empty.
 *
 * - Pure of env/DB wiring: it takes an executor, so it can run from the CLI seeder, a cron job, or a
 *   rolled-back transaction in tests.
 * - Bookings are generated in memory with the same pure `buildSlots` used by the real availability
 *   engine, so they respect opening hours and never double-book a resource (few queries -> fast).
 * - Dates are relative to "now" (about two weeks of history and one week ahead), so the dashboard
 *   charts and "upcoming" lists always look alive after a reset.
 */
import { inArray } from "drizzle-orm";
import { DEMO_ACCOUNTS, addDays, dayOfWeekOf, toZonedDate, zonedToUtc } from "../shared";
import { buildSlots } from "../lib/availability";
import type { Executor } from "./client";
import * as schema from "./schema";

type BookingInsert = typeof schema.bookings.$inferInsert;
type AuditInsert = typeof schema.auditLogs.$inferInsert;

const TZ = "Asia/Jakarta";
const IMG = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=70`;

// Extra profiles without a Supabase login: they only make the user list and booking history richer.
const EXTRA_PROFILES = [
  { id: "00000000-0000-4000-8000-0000000000a1", email: "dewi.lestari@example.com", fullName: "Dewi Lestari", phone: "+62 812-1111-0001", role: "customer", active: true },
  { id: "00000000-0000-4000-8000-0000000000a2", email: "budi.santoso@example.com", fullName: "Budi Santoso", phone: "+62 812-1111-0002", role: "customer", active: true },
  { id: "00000000-0000-4000-8000-0000000000a3", email: "rina.kusuma@example.com", fullName: "Rina Kusuma", phone: "+62 812-1111-0003", role: "staff", active: false },
];

const GUESTS = [
  { name: "Andi (walk-in)", phone: "+62 813-2222-0001" },
  { name: "Maya (walk-in)", phone: "+62 813-2222-0002" },
  { name: "Tono (walk-in)", phone: "+62 813-2222-0003" },
];
const NOTES = ["Birthday celebration", "Please prepare extra towels", "Sensitive scalp", "Arriving a few minutes late", "Anniversary, a quiet corner please", "First visit"];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DemoSeedResult { skipped: boolean; counts: Record<string, number> }

/** Fills all tables. With `reset` it first wipes bookings, logs and catalog data (profiles are kept). */
export async function seedDemoData(ex: Executor, opts: { reset?: boolean; now?: number } = {}): Promise<DemoSeedResult> {
  const now = opts.now ?? Date.now();
  if (!opts.reset) {
    const existing = await ex.select({ id: schema.categories.id }).from(schema.categories).limit(1);
    if (existing.length > 0) return { skipped: true, counts: {} };
  }
  if (opts.reset) {
    // Children before parents.
    await ex.delete(schema.bookings);
    await ex.delete(schema.auditLogs);
    await ex.delete(schema.schedules);
    await ex.delete(schema.resources);
    await ex.delete(schema.services);
    await ex.delete(schema.categories);
  }

  // ---- business settings ----
  const settings = {
    id: 1, name: "Glow & Groove", timezone: TZ, currency: "IDR", slotIntervalMin: 30, minAdvanceMin: 60, maxAdvanceDays: 60, cancelDeadlineHours: 2,
    // Customer bookings start as "pending" so staff can demo the confirm / complete workflow.
    autoConfirm: false,
    description: "Hair, spa and karaoke under one roof. Pick a service and book your slot in seconds.",
    phone: "+62 812-3456-7890", address: "Jl. Sudirman No. 123, Jakarta",
    heroImageUrl: IMG("1633681926022-84c23e8cb2d6"),
  };
  await ex.insert(schema.businessSettings).values(settings).onConflictDoUpdate({ target: schema.businessSettings.id, set: settings });

  // ---- roles / profiles lookup ----
  const roleRows = await ex.select().from(schema.roles);
  const roleId = (name: string) => roleRows.find((r) => r.name === name)?.id;
  const extra = EXTRA_PROFILES.filter((p) => roleId(p.role));
  for (const p of extra) {
    await ex.insert(schema.profiles)
      .values({ id: p.id, email: p.email, fullName: p.fullName, phone: p.phone, roleId: roleId(p.role)!, active: p.active })
      .onConflictDoNothing();
  }
  const demoEmails = DEMO_ACCOUNTS.map((a) => a.email);
  const profileRows = await ex.select().from(schema.profiles).where(inArray(schema.profiles.email, [...demoEmails, ...extra.map((p) => p.email)]));
  const idOf = (email: string) => profileRows.find((p) => p.email === email)?.id ?? null;
  const admin = { id: idOf("admin@example.com"), email: "admin@example.com" };
  const staff = { id: idOf("staff@example.com"), email: "staff@example.com" };
  const customers = [
    { id: idOf("customer1@example.com"), email: "customer1@example.com" },
    { id: idOf("customer2@example.com"), email: "customer2@example.com" },
    { id: idOf("dewi.lestari@example.com"), email: "dewi.lestari@example.com" },
    { id: idOf("budi.santoso@example.com"), email: "budi.santoso@example.com" },
  ];

  // ---- catalog ----
  const cats = await ex.insert(schema.categories).values([
    { name: "Hair", description: "Cuts, colour and treatments", sortOrder: 1 },
    { name: "Spa & Wellness", description: "Massage and facials", sortOrder: 2 },
    { name: "Karaoke", description: "Private rooms for groups", sortOrder: 3 },
    { name: "Seasonal", description: "Limited-time offers (hidden)", sortOrder: 4, active: false },
  ]).returning();
  const cat = (n: string) => cats.find((c) => c.name === n)!.id;

  const svcs = await ex.insert(schema.services).values([
    { categoryId: cat("Hair"), name: "Haircut & Style", description: "Consultation, wash, cut and blow-dry.", durationMin: 45, price: 75_000, resourceType: "chair", imageUrl: IMG("1560066984-138dadb4c035") },
    { categoryId: cat("Hair"), name: "Hair Colouring", description: "Full colour with a professional stylist.", durationMin: 120, price: 350_000, resourceType: "chair", imageUrl: IMG("1522337360788-8b13dee7a37e") },
    { categoryId: cat("Hair"), name: "Creambath", description: "Deep conditioning scalp treatment.", durationMin: 60, price: 120_000, resourceType: "chair", imageUrl: IMG("1521590832167-7bcbfaa6381f") },
    { categoryId: cat("Spa & Wellness"), name: "Relaxing Massage", description: "60 minutes of full-body massage.", durationMin: 60, price: 200_000, resourceType: "bed", imageUrl: IMG("1544161515-4ab6ce6db874") },
    { categoryId: cat("Spa & Wellness"), name: "Aromatherapy Facial", description: "Cleansing facial with essential oils.", durationMin: 75, price: 250_000, resourceType: "bed", imageUrl: IMG("1540555700478-4be289fbecef") },
    { categoryId: cat("Spa & Wellness"), name: "Free Consultation", description: "A quick chat about what suits you. No room needed.", durationMin: 15, price: 0, resourceType: null },
    { categoryId: cat("Karaoke"), name: "Karaoke Room (2 hours)", description: "Private room with a full song library.", durationMin: 120, price: 250_000, resourceType: "room", imageUrl: IMG("1516280440614-37939bbacd81") },
    { categoryId: cat("Karaoke"), name: "Party Room (3 hours)", description: "Big room for celebrations, snacks included.", durationMin: 180, price: 600_000, resourceType: "room", imageUrl: IMG("1470229722913-7c0e2dbbafd3") },
    { categoryId: cat("Seasonal"), name: "Holiday Promo Package", description: "Hidden: shows how inactive services behave.", durationMin: 90, price: 300_000, resourceType: "chair", active: false },
  ]).returning();

  const resRows = await ex.insert(schema.resources).values([
    { name: "Chair 1", type: "chair" }, { name: "Chair 2", type: "chair" }, { name: "Chair 3", type: "chair" },
    { name: "Bed 1", type: "bed" }, { name: "Bed 2", type: "bed" },
    { name: "Room A", type: "room", capacity: 6 }, { name: "Room B", type: "room", capacity: 8 },
    { name: "Room C (VIP)", type: "room", capacity: 12 },
    { name: "Room D (maintenance)", type: "room", capacity: 6, active: false },
  ]).returning();
  const res = (n: string) => resRows.find((r) => r.name === n)!.id;

  // ---- schedules: business hours (resource NULL) plus a few resources with their own hours ----
  // NOTE: a resource that has its own schedule gets a row for ALL 7 days. The availability engine only
  // reads the rows of the requested weekday, so a missing day would silently fall back to business hours.
  const sched: (typeof schema.schedules.$inferInsert)[] = [];
  for (let d = 0; d < 7; d++) sched.push({ resourceId: null, dayOfWeek: d, openTime: "10:00", closeTime: d === 0 ? "18:00" : "21:00" });
  for (const bed of ["Bed 1", "Bed 2"]) for (let d = 0; d < 7; d++) sched.push({ resourceId: res(bed), dayOfWeek: d, openTime: d === 0 ? "10:00" : "09:00", closeTime: d === 0 ? "18:00" : "20:00" });
  for (const room of ["Room A", "Room B"]) for (let d = 0; d < 7; d++) sched.push({ resourceId: res(room), dayOfWeek: d, openTime: "12:00", closeTime: "23:00" });
  for (let d = 0; d < 7; d++) sched.push({ resourceId: res("Room C (VIP)"), dayOfWeek: d, openTime: "16:00", closeTime: "23:00" });
  for (let d = 0; d < 7; d++) sched.push({ resourceId: res("Chair 3"), dayOfWeek: d, openTime: "11:00", closeTime: "20:00" });
  await ex.insert(schema.schedules).values(sched);

  // ---- bookings (in memory, conflict-free) ----
  const rand = rng(20_260_101);
  const pick = <T>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const activeSvcs = svcs.filter((s) => s.active);
  const weighted = [...activeSvcs, ...activeSvcs.filter((s) => s.resourceType === "chair"), ...activeSvcs.filter((s) => s.resourceType === "room")];
  const today = toZonedDate(new Date(now), TZ);
  const guestOrExtra = [...customers, ...GUESTS.map(() => null)];
  const bookings: BookingInsert[] = [];
  const busy: { resourceId: string | null; startAt: Date; endAt: Date }[] = [];
  let n = 0;

  for (let off = -14; off <= 7; off++) {
    const date = addDays(today, off);
    const dow = dayOfWeekOf(date);
    const weekend = dow === 0 || dow === 5 || dow === 6;
    const target = off <= 0 ? (weekend ? 9 : 6) : (weekend ? 5 : 3);
    const todaysSchedules = sched.filter((s) => s.dayOfWeek === dow).map((s) => ({ resourceId: s.resourceId ?? null, openTime: s.openTime, closeTime: s.closeTime }));

    for (let i = 0; i < target; i++) {
      const svc = pick(weighted);
      const resourceIds: (string | null)[] = svc.resourceType ? resRows.filter((r) => r.active && r.type === svc.resourceType).map((r) => r.id) : [null];
      const slots = buildSlots({
        durationMin: svc.durationMin, settings: { timezone: TZ, slotIntervalMin: 30, minAdvanceMin: 0 }, date, now, ignoreAdvance: true,
        resourceIds, schedules: todaysSchedules, busy,
      });
      if (slots.length === 0) continue;
      const slot = pick(slots);
      const resourceId = pick(slot.resourceIds);
      const startAt = new Date(slot.startAt), endAt = new Date(slot.endAt);

      // Deterministic rotation so each demo customer always has history AND upcoming bookings.
      const who = n % 3 === 0 ? customers[0] : n % 3 === 1 ? customers[1] : guestOrExtra[Math.floor(n / 3) % guestOrExtra.length];
      const guest = who === null ? GUESTS[n % GUESTS.length] : null;

      let status: BookingInsert["status"];
      const r = rand();
      if (endAt.getTime() <= now) status = r < 0.8 ? "completed" : r < 0.93 ? "cancelled" : "no_show";
      else if (startAt.getTime() <= now) status = "confirmed"; // in progress
      else status = r < 0.55 ? "confirmed" : r < 0.9 ? "pending" : "cancelled";

      const createdAt = new Date(Math.min(now, startAt.getTime() - (1 + Math.floor(rand() * 5)) * 86_400_000));
      const id = crypto.randomUUID();
      bookings.push({
        id, customerId: who?.id ?? null, guestName: guest?.name ?? null, guestPhone: guest?.phone ?? null,
        serviceId: svc.id, resourceId, startAt, endAt, status, price: svc.price,
        notes: rand() < 0.2 ? pick(NOTES) : null,
        createdBy: who?.id ?? staff.id, createdAt,
      });
      if (status !== "cancelled") busy.push({ resourceId, startAt, endAt });
      n++;
    }
  }
  if (bookings.length) await ex.insert(schema.bookings).values(bookings);

  // ---- audit logs: config events plus the life cycle of recent bookings ----
  const at = (off: number, hhmm: string) => zonedToUtc(addDays(today, off), hhmm, TZ);
  const logs: AuditInsert[] = [
    { actor: admin, action: "settings.update", entity: "settings", entityId: "1", meta: { name: settings.name }, createdAt: at(-14, "09:00") },
    ...cats.map((c, i) => ({ actor: admin, action: "category.create", entity: "category", entityId: c.id, meta: { name: c.name }, createdAt: at(-14, `09:${10 + i}`) })),
    ...svcs.map((s, i) => ({ actor: staff, action: "service.create", entity: "service", entityId: s.id, meta: { name: s.name }, createdAt: at(-13, `10:${String(10 + i).padStart(2, "0")}`) })),
    ...resRows.map((r, i) => ({ actor: staff, action: "resource.create", entity: "resource", entityId: r.id, meta: { name: r.name }, createdAt: at(-13, `11:${String(10 + i).padStart(2, "0")}`) })),
    { actor: staff, action: "schedule.update", entity: "schedule", entityId: res("Room C (VIP)"), meta: { count: 4 }, createdAt: at(-12, "09:30") },
    { actor: admin, action: "role.update", entity: "role", entityId: roleId("staff") ?? null, meta: { name: "staff" }, createdAt: at(-12, "14:00") },
  ].map(({ actor, ...l }) => ({ ...l, actorId: actor.id, actorEmail: actor.email }));

  const emailOf = (id: string | null | undefined) => profileRows.find((p) => p.id === id)?.email ?? null;
  for (const b of bookings.slice(-40)) {
    const manual = !b.customerId;
    logs.push({
      actorId: manual ? staff.id : b.customerId, actorEmail: manual ? staff.email : emailOf(b.customerId),
      action: manual ? "booking.create_manual" : "booking.create", entity: "booking", entityId: b.id,
      meta: manual ? { guest: b.guestName } : null, createdAt: b.createdAt as Date,
    });
    if (b.status === "completed" || b.status === "no_show" || b.status === "confirmed") {
      logs.push({
        actorId: staff.id, actorEmail: staff.email, action: "booking.status", entity: "booking", entityId: b.id,
        meta: { status: b.status }, createdAt: new Date(Math.min(now, (b.createdAt as Date).getTime() + 3_600_000)),
      });
    } else if (b.status === "cancelled") {
      logs.push({ actorId: b.customerId ?? staff.id, actorEmail: emailOf(b.customerId) ?? staff.email, action: "booking.cancel", entity: "booking", entityId: b.id, createdAt: new Date(Math.min(now, (b.createdAt as Date).getTime() + 7_200_000)) });
    }
  }
  await ex.insert(schema.auditLogs).values(logs);

  return {
    skipped: false,
    counts: {
      categories: cats.length, services: svcs.length, resources: resRows.length, schedules: sched.length,
      profiles: profileRows.length, bookings: bookings.length, auditLogs: logs.length,
    },
  };
}

/** Roles and default business settings: always safe to run (idempotent). */
export async function seedCore(ex: Executor, defaultRoles: { name: string; description: string; permissions: string[]; isSystem: boolean }[]) {
  for (const r of defaultRoles) {
    await ex.insert(schema.roles).values(r).onConflictDoUpdate({
      target: schema.roles.name,
      set: r.isSystem ? { permissions: r.permissions, isSystem: true } : { description: r.description },
    });
  }
  await ex.insert(schema.businessSettings).values({ id: 1, name: "My Business" }).onConflictDoNothing();
}

