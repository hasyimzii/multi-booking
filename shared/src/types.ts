import type { BookingStatus } from "./schemas";

export interface Settings {
  id: number; name: string; description: string | null; phone: string | null; address: string | null; heroImageUrl: string | null;
  timezone: string; currency: string; slotIntervalMin: number; minAdvanceMin: number; maxAdvanceDays: number; cancelDeadlineHours: number; autoConfirm: boolean;
}
export interface Category { id: string; name: string; description: string | null; sortOrder: number; active: boolean }
export interface Service {
  id: string; categoryId: string; name: string; description: string | null; durationMin: number; price: number;
  resourceType: string | null; imageUrl: string | null; active: boolean;
}
export interface Resource { id: string; name: string; type: string; capacity: number; active: boolean }
export interface ScheduleEntry { id: string; resourceId: string | null; dayOfWeek: number; openTime: string; closeTime: string }
export interface Role { id: string; name: string; description: string | null; permissions: string[]; isSystem: boolean; userCount?: number }
export interface Me {
  id: string; email: string; fullName: string | null; phone: string | null; roleId: string; roleName: string; permissions: string[];
  /** true for the shared demo accounts while the server runs in DEMO_MODE */
  isDemo?: boolean;
}
export interface UserRow {
  id: string; email: string; fullName: string | null; phone: string | null; roleId: string; roleName: string; active: boolean; createdAt: string;
}
export interface Slot { startAt: string; endAt: string; resourceIds: (string | null)[] }
export interface BookingRow {
  id: string; startAt: string; endAt: string; status: BookingStatus; price: number; notes: string | null;
  serviceId: string; serviceName: string; resourceId: string | null; resourceName: string | null;
  customerId: string | null; customerName: string | null; customerPhone: string | null;
}
export interface AuditLog {
  id: string; actorId: string | null; actorEmail: string | null; action: string; entity: string; entityId: string | null;
  meta: unknown; createdAt: string;
}
export interface DashboardSummary {
  date: string; todayTotal: number; todayRevenue: number; weekTotal: number; pendingTotal: number;
  byStatus: Record<string, number>; upcoming: BookingRow[];
  daily: { date: string; count: number; revenue: number }[]; // last 7 local days, oldest first
  topServices: { name: string; count: number; revenue: number }[]; // last 30 days, top 5 by bookings
}
