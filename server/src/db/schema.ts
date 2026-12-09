import { sql } from "drizzle-orm";
import {
  boolean, index, integer, jsonb, pgTable, smallint, text, time, timestamp, uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description"),
  permissions: text("permissions").array().notNull().default(sql`'{}'::text[]`),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: createdAt(),
});

// id = auth.users.id from Supabase Auth
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull(),
  fullName: text("full_name"),
  phone: text("phone"),
  roleId: uuid("role_id").notNull().references(() => roles.id),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const businessSettings = pgTable("business_settings", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull().default("My Business"),
  description: text("description"),
  phone: text("phone"),
  address: text("address"),
  heroImageUrl: text("hero_image_url"),
  timezone: text("timezone").notNull().default("Asia/Jakarta"),
  currency: text("currency").notNull().default("IDR"),
  slotIntervalMin: integer("slot_interval_min").notNull().default(30),
  minAdvanceMin: integer("min_advance_min").notNull().default(60),
  maxAdvanceDays: integer("max_advance_days").notNull().default(60),
  cancelDeadlineHours: integer("cancel_deadline_hours").notNull().default(0),
  autoConfirm: boolean("auto_confirm").notNull().default(true),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const services = pgTable("services", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  name: text("name").notNull(),
  description: text("description"),
  durationMin: integer("duration_min").notNull(),
  price: integer("price").notNull().default(0),
  resourceType: text("resource_type"),
  imageUrl: text("image_url"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const resources = pgTable("resources", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  capacity: integer("capacity").notNull().default(1),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

// resource_id NULL = business hours (default for resources without their own schedule)
export const schedules = pgTable("schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  resourceId: uuid("resource_id").references(() => resources.id, { onDelete: "cascade" }),
  dayOfWeek: smallint("day_of_week").notNull(),
  openTime: time("open_time").notNull(),
  closeTime: time("close_time").notNull(),
});

export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").references(() => profiles.id),
  guestName: text("guest_name"),
  guestPhone: text("guest_phone"),
  serviceId: uuid("service_id").notNull().references(() => services.id),
  resourceId: uuid("resource_id").references(() => resources.id),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("confirmed"),
  price: integer("price").notNull().default(0),
  notes: text("notes"),
  createdBy: uuid("created_by").references(() => profiles.id),
  createdAt: createdAt(),
}, (t) => [
  index("bookings_start_idx").on(t.startAt),
  index("bookings_resource_idx").on(t.resourceId, t.startAt),
  index("bookings_customer_idx").on(t.customerId),
]);

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id"),
  actorEmail: text("actor_email"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  meta: jsonb("meta"),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);
