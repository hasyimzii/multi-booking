import { describe, expect, test } from "bun:test";
import { buildSlots, type BuildSlotsInput } from "./availability";

// 2026-12-08 is a Tuesday. In Asia/Jakarta (UTC+7), 09:00 local = 02:00Z.
const DATE = "2026-12-08";
const LONG_AGO = Date.parse("2020-01-01T00:00:00Z"); // "now" far in the past so advance-notice rules don't interfere
const R1 = "11111111-1111-1111-1111-111111111111";
const R2 = "22222222-2222-2222-2222-222222222222";

const hours = (open: string, close: string, resourceId: string | null = null) => ({ resourceId, openTime: open, closeTime: close });
const z = (hhmm: string, date = DATE) => `${date}T${hhmm}:00.000Z`; // helper to write expected UTC instants
const busy = (resourceId: string | null, startUtc: string, endUtc: string) => ({ resourceId, startAt: new Date(startUtc), endAt: new Date(endUtc) });
const starts = (slots: { startAt: string }[]) => slots.map((s) => s.startAt);

function build(over: Partial<BuildSlotsInput> = {}) {
  return buildSlots({
    durationMin: 60,
    settings: { timezone: "Asia/Jakarta", slotIntervalMin: 30, minAdvanceMin: 0 },
    date: DATE, now: LONG_AGO,
    resourceIds: [R1], schedules: [hours("09:00", "12:00")], busy: [],
    ...over,
  });
}

describe("buildSlots: generation", () => {
  test("steps through opening hours; the last slot must still fit the duration", () => {
    // 09:00-12:00, 60 min, every 30 -> 09:00 09:30 10:00 10:30 11:00 (11:30 would end at 12:30)
    expect(starts(build())).toEqual([z("02:00"), z("02:30"), z("03:00"), z("03:30"), z("04:00")]);
  });

  test("each slot ends duration minutes after it starts", () => {
    const [first] = build();
    expect(first.startAt).toBe(z("02:00"));
    expect(first.endAt).toBe(z("03:00"));
  });

  test("a service exactly as long as the window gets one slot; longer gets none", () => {
    expect(starts(build({ schedules: [hours("09:00", "10:00")] }))).toEqual([z("02:00")]);
    expect(build({ schedules: [hours("09:00", "10:00")], durationMin: 90 })).toEqual([]);
  });

  test("respects the slot interval setting", () => {
    const slots = build({ durationMin: 30, schedules: [hours("09:00", "10:00")], settings: { timezone: "Asia/Jakarta", slotIntervalMin: 15, minAdvanceMin: 0 } });
    expect(starts(slots)).toEqual([z("02:00"), z("02:15"), z("02:30")]);
  });

  test("accepts Postgres time strings with seconds", () => {
    expect(starts(build({ schedules: [hours("09:00:00", "10:00:00")] }))).toEqual([z("02:00")]);
  });

  test("closed day (no schedule rows) has no slots", () => {
    expect(build({ schedules: [] })).toEqual([]);
  });

  test("split shifts: nothing is offered during the break", () => {
    const slots = build({ schedules: [hours("09:00", "12:00"), hours("13:00", "15:00")] });
    const s = starts(slots);
    expect(s).toContain(z("04:00"));   // 11:00 local, last morning slot
    expect(s).not.toContain(z("05:00")); // 12:00 local, in the break
    expect(s).not.toContain(z("05:30")); // 12:30 local, in the break
    expect(s).toContain(z("06:00"));   // 13:00 local, first afternoon slot
  });

  test("slots are sorted ascending and unique", () => {
    const s = starts(build({ resourceIds: [R1, R2], schedules: [hours("09:00", "12:00")] }));
    expect(s).toEqual([...s].sort());
    expect(new Set(s).size).toBe(s.length);
  });

  test("uses the business timezone (Asia/Makassar is UTC+8)", () => {
    const slots = build({ settings: { timezone: "Asia/Makassar", slotIntervalMin: 30, minAdvanceMin: 0 }, schedules: [hours("09:00", "10:00")] });
    expect(starts(slots)).toEqual([z("01:00")]);
  });
});

describe("buildSlots: conflicts with existing bookings", () => {
  // R1 is busy 10:00-11:00 local (03:00Z-04:00Z)
  test("overlapping slots are removed; slots that merely touch the booking stay", () => {
    const slots = build({ busy: [busy(R1, z("03:00"), z("04:00"))] });
    // 09:00-10:00 touches the start (ok), 09:30..10:30 overlap (no), 11:00-12:00 touches the end (ok)
    expect(starts(slots)).toEqual([z("02:00"), z("04:00")]);
  });

  test("a booking that started the previous evening still blocks the first slots", () => {
    // 23:30 (7th) -> 00:30 (8th) local, in UTC: 16:30Z -> 17:30Z on the 7th
    const slots = build({
      durationMin: 30, schedules: [hours("00:00", "02:00")],
      busy: [busy(R1, "2026-12-07T16:30:00.000Z", "2026-12-07T17:30:00.000Z")],
    });
    expect(starts(slots)).not.toContain("2026-12-07T17:00:00.000Z"); // 00:00 local: blocked
    expect(starts(slots)).toContain("2026-12-07T17:30:00.000Z");     // 00:30 local: free
  });

  test("a resource that is fully booked offers nothing", () => {
    expect(build({ busy: [busy(R1, z("02:00"), z("05:00"))] })).toEqual([]);
  });

  test("bookings of other resources do not block this one", () => {
    const slots = build({ busy: [busy(R2, z("02:00"), z("05:00"))] });
    expect(slots.length).toBe(5);
  });
});

describe("buildSlots: multiple resources", () => {
  test("a slot lists every resource that is free for the whole duration", () => {
    const slots = build({ resourceIds: [R1, R2] });
    expect(slots[0].resourceIds).toEqual([R1, R2]);
  });

  test("when one resource is busy, only the other is offered; when both are, the slot disappears", () => {
    const slots = build({
      resourceIds: [R1, R2],
      busy: [busy(R1, z("03:00"), z("04:00")), busy(R2, z("03:00"), z("03:30"))],
    });
    const at = (hhmm: string) => slots.find((s) => s.startAt === z(hhmm));
    expect(at("03:00")).toBeUndefined();                 // 10:00: R1 busy, R2 busy
    expect(at("03:30")?.resourceIds).toEqual([R2]);      // 10:30: R1 busy until 11:00, R2 free again
    expect(at("02:00")?.resourceIds).toEqual([R1, R2]);  // 09:00: both free
  });

  test("a resource's own schedule overrides business hours; others fall back to business hours", () => {
    const slots = build({
      resourceIds: [R1, R2],
      schedules: [hours("09:00", "17:00"), hours("10:00", "12:00", R1)], // R1 only works 10-12
    });
    const at = (hhmm: string) => slots.find((s) => s.startAt === z(hhmm));
    expect(at("02:00")?.resourceIds).toEqual([R2]);      // 09:00: R1 not open yet
    expect(at("03:00")?.resourceIds).toEqual([R1, R2]);  // 10:00: both
    expect(at("05:00")?.resourceIds).toEqual([R2]);      // 12:00: R1 closed
  });
});

describe("buildSlots: services without a resource", () => {
  test("slots carry a null resource and existing bookings never block them", () => {
    const slots = build({ resourceIds: [null], busy: [busy(null, z("02:00"), z("05:00"))] });
    expect(slots.length).toBe(5);
    expect(slots.every((s) => s.resourceIds.length === 1 && s.resourceIds[0] === null)).toBe(true);
  });
});

describe("buildSlots: advance notice", () => {
  const nowAt = Date.parse(z("03:00")); // 10:00 local

  test("slots earlier than now + minAdvance are dropped; a slot exactly at the limit is kept", () => {
    const slots = build({ now: nowAt, settings: { timezone: "Asia/Jakarta", slotIntervalMin: 30, minAdvanceMin: 60 } });
    // earliest allowed = 11:00 local
    expect(starts(slots)).toEqual([z("04:00")]);
  });

  test("ignoreAdvance (staff) includes slots that are already past", () => {
    const slots = build({ now: nowAt, ignoreAdvance: true, settings: { timezone: "Asia/Jakarta", slotIntervalMin: 30, minAdvanceMin: 60 } });
    expect(slots.length).toBe(5);
  });

  test("everything is dropped once the day is over", () => {
    expect(build({ now: Date.parse(z("10:00")) })).toEqual([]);
  });
});
