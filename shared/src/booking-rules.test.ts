import { describe, expect, test } from "bun:test";
import { cancelDeadlineAt, customerCancelBlockReason, isActiveStatus, reoccupiesSlot } from "./booking-rules";

const H = 3_600_000;
const START = Date.UTC(2030, 0, 8, 10, 0); // booking starts 2030-01-08 10:00Z
const booking = (status = "confirmed") => ({ status, startAt: new Date(START).toISOString() });

describe("isActiveStatus / reoccupiesSlot", () => {
  test("only pending and confirmed occupy a slot", () => {
    expect(["pending", "confirmed"].every(isActiveStatus)).toBe(true);
    expect(["cancelled", "completed", "no_show", "", "nonsense"].some(isActiveStatus)).toBe(false);
  });

  test("reoccupiesSlot is true only when a freed slot becomes occupied again", () => {
    for (const from of ["cancelled", "completed", "no_show"]) for (const to of ["pending", "confirmed"]) expect(reoccupiesSlot(from, to), `${from} -> ${to}`).toBe(true);
    // active -> active (e.g. confirming a pending booking) keeps the slot occupied: nothing to re-check
    expect(reoccupiesSlot("pending", "confirmed")).toBe(false);
    expect(reoccupiesSlot("confirmed", "pending")).toBe(false);
    // anything that frees the slot, or moves between freed states, never needs a check
    expect(reoccupiesSlot("confirmed", "cancelled")).toBe(false);
    expect(reoccupiesSlot("confirmed", "completed")).toBe(false);
    expect(reoccupiesSlot("cancelled", "no_show")).toBe(false);
    expect(reoccupiesSlot("cancelled", "cancelled")).toBe(false);
  });
});

describe("customerCancelBlockReason", () => {
  test("no deadline (0): allowed until the booking starts", () => {
    expect(customerCancelBlockReason(booking(), START - 1, 0)).toBeNull();
    expect(customerCancelBlockReason(booking(), START, 0)).toBeNull();                 // exactly at start
    expect(customerCancelBlockReason(booking(), START + 1, 0)).toBe("This booking has already started");
  });

  test("deadline: allowed up to and including exactly N hours before, blocked one millisecond later", () => {
    expect(customerCancelBlockReason(booking(), START - 2 * H - 1, 2)).toBeNull();
    expect(customerCancelBlockReason(booking(), START - 2 * H, 2)).toBeNull();         // boundary: still allowed
    expect(customerCancelBlockReason(booking(), START - 2 * H + 1, 2)).toBe("Bookings can only be cancelled at least 2 hours before the start time");
  });

  test("message uses singular for one hour and the deadline can be long", () => {
    expect(customerCancelBlockReason(booking(), START - 30 * 60_000, 1)).toBe("Bookings can only be cancelled at least 1 hour before the start time");
    expect(customerCancelBlockReason(booking(), START - 47 * H, 48)).toContain("48 hours");
    expect(customerCancelBlockReason(booking(), START - 49 * H, 48)).toBeNull();
  });

  test("a booking that already started is reported as started, even with a deadline", () => {
    expect(customerCancelBlockReason(booking(), START + 5 * 60_000, 3)).toBe("This booking has already started");
  });

  test("bookings that are not active cannot be cancelled, whatever the time", () => {
    for (const status of ["cancelled", "completed", "no_show"]) {
      expect(customerCancelBlockReason(booking(status), START - 100 * H, 0), status).toBe("This booking can no longer be cancelled");
    }
  });

  test("accepts Date and ISO string start times alike", () => {
    expect(customerCancelBlockReason({ status: "pending", startAt: new Date(START) }, START - 5 * H, 2)).toBeNull();
  });
});

describe("cancelDeadlineAt", () => {
  test("is the start time minus N hours", () => {
    expect(cancelDeadlineAt(new Date(START), 2).getTime()).toBe(START - 2 * H);
    expect(cancelDeadlineAt(new Date(START).toISOString(), 0).getTime()).toBe(START);
  });
});
