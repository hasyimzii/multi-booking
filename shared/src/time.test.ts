import { describe, expect, test } from "bun:test";
import { addDays, dayOfWeekOf, formatDateTime, formatTime, toZonedDate, zonedToUtc } from "./time";

const iso = (d: Date) => d.toISOString();

describe("zonedToUtc", () => {
  test("Asia/Jakarta (UTC+7, no DST)", () => {
    expect(iso(zonedToUtc("2026-12-08", "09:00", "Asia/Jakarta"))).toBe("2026-12-08T02:00:00.000Z");
  });

  test("Asia/Makassar (UTC+8)", () => {
    expect(iso(zonedToUtc("2026-12-08", "09:00", "Asia/Makassar"))).toBe("2026-12-08T01:00:00.000Z");
  });

  test("UTC is the identity", () => {
    expect(iso(zonedToUtc("2026-12-08", "09:30", "UTC"))).toBe("2026-12-08T09:30:00.000Z");
  });

  test("local midnight in a UTC+ zone lands on the previous UTC day", () => {
    expect(iso(zonedToUtc("2026-12-08", "00:00", "Asia/Jakarta"))).toBe("2026-12-07T17:00:00.000Z");
  });

  test("DST-observing zone: winter vs summer offsets (America/New_York)", () => {
    expect(iso(zonedToUtc("2026-01-15", "09:00", "America/New_York"))).toBe("2026-01-15T14:00:00.000Z"); // EST, UTC-5
    expect(iso(zonedToUtc("2026-07-15", "09:00", "America/New_York"))).toBe("2026-07-15T13:00:00.000Z"); // EDT, UTC-4
  });

  test("a local day that crosses a DST change is 23h long (spring forward)", () => {
    const start = zonedToUtc("2026-03-08", "00:00", "America/New_York");
    const next = zonedToUtc("2026-03-09", "00:00", "America/New_York");
    expect((next.getTime() - start.getTime()) / 3_600_000).toBe(23);
  });

  test("a local day that crosses a DST change is 25h long (fall back)", () => {
    const start = zonedToUtc("2026-11-01", "00:00", "America/New_York");
    const next = zonedToUtc("2026-11-02", "00:00", "America/New_York");
    expect((next.getTime() - start.getTime()) / 3_600_000).toBe(25);
  });
});

describe("toZonedDate", () => {
  test("converts an instant to the local calendar date", () => {
    expect(toZonedDate(new Date("2026-12-07T20:00:00Z"), "Asia/Jakarta")).toBe("2026-12-08");
  });

  test("boundary: 16:59:59Z is still the 7th in Jakarta, 17:00:00Z is the 8th", () => {
    expect(toZonedDate(new Date("2026-12-07T16:59:59Z"), "Asia/Jakarta")).toBe("2026-12-07");
    expect(toZonedDate(new Date("2026-12-07T17:00:00Z"), "Asia/Jakarta")).toBe("2026-12-08");
  });

  test("round-trips with zonedToUtc", () => {
    const d = zonedToUtc("2026-12-08", "23:30", "Asia/Jakarta");
    expect(toZonedDate(d, "Asia/Jakarta")).toBe("2026-12-08");
  });
});

describe("dayOfWeekOf", () => {
  test("0 = Sunday ... 6 = Saturday", () => {
    expect(dayOfWeekOf("2026-12-06")).toBe(0); // Sunday
    expect(dayOfWeekOf("2026-12-07")).toBe(1); // Monday
    expect(dayOfWeekOf("2026-12-12")).toBe(6); // Saturday
  });
});

describe("addDays", () => {
  test("crosses month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  test("handles leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  test("zero is the identity", () => {
    expect(addDays("2026-12-08", 0)).toBe("2026-12-08");
  });
});

describe("formatting", () => {
  test("formatTime renders in the business timezone, 24h", () => {
    expect(formatTime("2026-12-08T02:00:00Z", "Asia/Jakarta")).toBe("09:00");
    expect(formatTime("2026-12-08T02:00:00Z", "UTC")).toBe("02:00");
  });

  test("formatDateTime uses the timezone for the date part too", () => {
    expect(formatDateTime("2026-12-07T20:00:00Z", "Asia/Jakarta")).toContain("8");
    expect(formatDateTime("2026-12-07T20:00:00Z", "UTC")).toContain("7");
  });
});
