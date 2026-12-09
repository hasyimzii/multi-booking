import { z } from "zod";
import { ALL_PERMISSIONS } from "./permissions";

const optText = z.string().trim().max(500).nullish().transform((v) => v || null);
const optUrl = z.string().trim().max(500).refine((v) => !v || /^https?:\/\//i.test(v), "Must be an http(s) URL").nullish().transform((v) => v || null);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format HH:MM");
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format YYYY-MM-DD");

export const BOOKING_STATUSES = ["pending", "confirmed", "completed", "cancelled", "no_show"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pending", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", no_show: "No-show",
};

export const settingsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: optText,
  phone: optText,
  address: optText,
  heroImageUrl: optUrl,
  timezone: z.string().min(1).default("Asia/Jakarta"),
  currency: z.string().min(1).max(8).default("IDR"),
  slotIntervalMin: z.coerce.number().int().min(5).max(240).default(30),
  minAdvanceMin: z.coerce.number().int().min(0).default(60),
  maxAdvanceDays: z.coerce.number().int().min(1).max(365).default(60),
  // Customers can cancel up to this many hours before the start (0 = until it starts). Staff are not limited.
  cancelDeadlineHours: z.coerce.number().int().min(0).max(720).default(0),
  autoConfirm: z.boolean().default(true),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: optText,
  sortOrder: z.coerce.number().int().default(0),
  active: z.boolean().default(true),
});

export const serviceSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().trim().min(1).max(120),
  description: optText,
  durationMin: z.coerce.number().int().min(5).max(1440),
  price: z.coerce.number().int().min(0),
  // Required resource type (e.g. "room", "table", "chair"); empty = no resource needed.
  resourceType: z.string().trim().max(60).nullish().transform((v) => v || null),
  imageUrl: optUrl,
  active: z.boolean().default(true),
});

export const resourceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(60),
  capacity: z.coerce.number().int().min(1).default(1),
  active: z.boolean().default(true),
});

export const scheduleSetSchema = z.object({
  resourceId: z.uuid().nullable(), // null = business hours
  entries: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), openTime: time, closeTime: time }))
    .refine((a) => a.every((e) => e.openTime < e.closeTime), "Closing time must be after opening time"),
});

export const availabilityQuerySchema = z.object({ serviceId: z.uuid(), date: dateStr });

export const createBookingSchema = z.object({
  serviceId: z.uuid(),
  resourceId: z.uuid().nullish(),
  startAt: z.iso.datetime(),
  notes: optText,
});

export const manualBookingSchema = createBookingSchema.extend({
  customerId: z.uuid().nullish(),
  guestName: z.string().trim().min(1).max(120),
  guestPhone: optText,
});

export const bookingStatusSchema = z.object({ status: z.enum(BOOKING_STATUSES) });

export const roleSchema = z.object({
  name: z.string().trim().min(2).max(40).regex(/^[a-z0-9_-]+$/, "Lowercase letters, digits, - or _"),
  description: optText,
  permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])),
});

export const userCreateSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
  fullName: z.string().trim().min(1).max(120),
  phone: optText,
  roleId: z.uuid(),
});

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: optText,
  roleId: z.uuid(),
  active: z.boolean(),
});

export const profileUpdateSchema = z.object({ fullName: z.string().trim().min(1).max(120), phone: optText });
