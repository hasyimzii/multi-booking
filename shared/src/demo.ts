/** Demo accounts: created by the seeder and offered as one-click logins on the sign-in page. */
export const DEMO_ACCOUNTS = [
  { key: "admin", email: "admin@example.com", fullName: "Admin Demo", role: "admin", title: "Admin", blurb: "Users, roles & permissions, activity log, and everything staff can do." },
  { key: "staff", email: "staff@example.com", fullName: "Staff Demo", role: "staff", title: "Staff", blurb: "Dashboard, all bookings, and master data (services, resources, schedules)." },
  { key: "customer1", email: "customer1@example.com", fullName: "Customer One", role: "customer", title: "Customer 1", blurb: "Browse the catalog, book a service, and see booking history." },
  { key: "customer2", email: "customer2@example.com", fullName: "Customer Two", role: "customer", title: "Customer 2", blurb: "A second customer with their own bookings." },
] as const;

export type DemoKey = (typeof DEMO_ACCOUNTS)[number]["key"];
export const DEMO_KEYS = DEMO_ACCOUNTS.map((a) => a.key) as [DemoKey, ...DemoKey[]];

export const isDemoEmail = (email: string | null | undefined) =>
  !!email && DEMO_ACCOUNTS.some((a) => a.email === email.toLowerCase());
