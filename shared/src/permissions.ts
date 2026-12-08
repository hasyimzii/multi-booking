export const PERMISSIONS = {
  BOOKING_CREATE: "booking:create",
  BOOKING_MANAGE: "booking:manage",
  DASHBOARD_VIEW: "dashboard:view",
  MASTER_MANAGE: "master:manage",
  USER_MANAGE: "user:manage",
  ROLE_MANAGE: "role:manage",
  LOG_VIEW: "log:view",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export const ALL_PERMISSIONS = Object.values(PERMISSIONS) as Permission[];

export const PERMISSION_LABELS: Record<Permission, string> = {
  "booking:create": "Create bookings",
  "booking:manage": "Manage all bookings",
  "dashboard:view": "View staff dashboard",
  "master:manage": "Manage master data",
  "user:manage": "Manage users",
  "role:manage": "Manage roles & permissions",
  "log:view": "View activity log",
};

export const DEFAULT_ROLES: { name: string; description: string; permissions: Permission[]; isSystem: boolean }[] = [
  { name: "admin", description: "Full administrator", permissions: ALL_PERMISSIONS, isSystem: true },
  {
    name: "staff",
    description: "Operational staff",
    permissions: ["booking:create", "booking:manage", "dashboard:view", "master:manage"],
    isSystem: false,
  },
  { name: "customer", description: "Customer", permissions: ["booking:create"], isSystem: true },
];

export const CUSTOMER_ROLE = "customer";
export const ADMIN_ROLE = "admin";
