/**
 * Pure booking rules shared by the server (authoritative) and the client (to disable buttons / explain why).
 * No env, no DB: easy to unit test.
 */

/** Statuses that occupy a slot (a resource cannot be double booked while a booking is in one of these). */
export const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"] as const;

export const isActiveStatus = (status: string) => (ACTIVE_BOOKING_STATUSES as readonly string[]).includes(status);

/** Moving from a status that frees the slot (cancelled / completed / no_show) back to one that occupies it. */
export const reoccupiesSlot = (from: string, to: string) => !isActiveStatus(from) && isActiveStatus(to);

const HOUR_MS = 3_600_000;

/** The last moment a customer may still cancel: `deadlineHours` before the booking starts. */
export const cancelDeadlineAt = (startAt: string | Date, deadlineHours: number) =>
  new Date(new Date(startAt).getTime() - deadlineHours * HOUR_MS);

/**
 * Why a CUSTOMER cannot cancel this booking right now, or `null` if they can.
 * Staff are not subject to this (they can cancel any active booking at any time).
 * Cancelling exactly at the deadline is still allowed ("at least N hours before").
 */
export function customerCancelBlockReason(
  booking: { status: string; startAt: string | Date },
  now: number,
  deadlineHours: number,
): string | null {
  if (!isActiveStatus(booking.status)) return "This booking can no longer be cancelled";
  const start = new Date(booking.startAt).getTime();
  if (now > start) return "This booking has already started";
  if (deadlineHours > 0 && now > start - deadlineHours * HOUR_MS) {
    return `Bookings can only be cancelled at least ${deadlineHours} ${deadlineHours === 1 ? "hour" : "hours"} before the start time`;
  }
  return null;
}
