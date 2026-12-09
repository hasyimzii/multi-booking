# Multi Booking (business-agnostic booking: salon, karaoke, etc.)

Bun monorepo: `client` (React + Vite), `server` (Hono + Drizzle), `shared` (Zod schemas, permissions, time helpers).

## MVP features
- **Customer**: service catalog, booking (pick date & slot), booking history with cancellation.
- **Staff**: dashboard, booking management (change status, manual/walk-in bookings), master data (business settings, categories, services, resources such as rooms/tables, schedules).
- **Admin**: user list (simulation only, see Accounts), roles & permissions (permission-based), activity log.

Business-agnostic model: a *service* may require a *resource of a given type* (e.g. `room`, `chair`, `table`).
Slots are computed per resource from its schedule (falling back to business hours), minus active bookings.
Services without a resource type are not capacity-limited.

## Tech stack
Bun · TypeScript · Hono (REST) · Drizzle ORM + Drizzle Kit · PostgreSQL on Supabase (Transaction Pooler) · Zod · Supabase Auth · React + Vite · TanStack Query · native `fetch` · Tailwind CSS · shadcn/ui-style components · Vercel.

## Setup
1. Create a Supabase project. Grab the **Transaction Pooler** URL (port 6543), `SUPABASE_URL`, the service role key and the anon key.
2. `bun install`
3. `cp server/.env.example server/.env` and `cp client/.env.example client/.env`, then fill them in.
   `ADMIN_EMAILS` = emails that automatically become admin on first login.
4. Migrate & seed (set `DIRECT_URL` to a port-5432 connection for drizzle-kit if possible):
   ```
   bun run db:migrate
   bun run db:seed          # roles, settings, demo accounts (dev only)
   bun run db:seed:demo     # + sample data for EVERY table (only if the catalog is empty)
   bun run db:seed:reset    # wipe bookings/logs/catalog, then refill the sample data (dev/demo databases only!)
   ```
5. Run: `bun run dev` (server :3000, client :5173) and sign in with a demo account below.

## Accounts
Accounts are **not** created from the web app (no sign-up page). The server still exposes `POST /api/admin/users` and `PUT /api/admin/users/:id` (permission `user:manage`), but the web client does not use them.
- `bun run db:seed` creates demo accounts (dev only, skipped when `NODE_ENV=production`; password from `SEED_PASSWORD`):
  `admin@example.com`, `staff@example.com`, `customer1@example.com`, `customer2@example.com`.
- Real accounts: create/edit/delete them in the **Supabase Dashboard → Authentication → Users**. On first login a `profiles` row is created automatically (role `customer`, or `admin` if the email is in `ADMIN_EMAILS`). To change a role or deactivate a user, edit the `profiles` table in **Table Editor**.
- Recommended: in Supabase **Authentication → Sign In / Providers**, turn off "Allow new users to sign up" so nobody can self-register through the public API.
- The **User Management** and **Roles & Permissions** pages in the app are *simulations*: changes live only in browser memory and vanish on refresh. A note is shown on each page. To change real permissions, edit the `roles` table in the Supabase Table Editor.

## Demo mode
Set `DEMO_MODE=true` on the **server** to show one-click logins ("Try as Admin / Staff / Customer 1 / Customer 2") on the sign-in page.
- No password is shipped to the browser: `POST /api/demo/login` asks Supabase for a magic-link token for an allow-listed demo email (no email is sent) and returns only the token hash; the client exchanges it with `supabase.auth.verifyOtp`. With `DEMO_MODE` off the endpoint is a 404 and the buttons are hidden.
- The demo accounts are shared, so while `DEMO_MODE` is on they cannot call the role/user write endpoints (403 "Disabled in the demo"), and a banner is shown while signed in as one. Booking and master-data actions stay enabled so the demo feels real.
- The demo accounts must exist: run `bun run db:seed` once against that Supabase project (from your machine, not production `NODE_ENV`).
- Fill the database with sample data: `bun run db:seed:demo`. The data is relative to today (about two weeks of history and one week ahead), so it looks current after every reset. Resetting later (e.g. with a cron job) is one call: `seedDemoData(db, { reset: true })` from `server/src/db/demo-data.ts`.
- Login attempts are rate limited per IP (best effort on serverless).

Changing the schema: edit `server/src/db/schema.ts` → `bun run db:generate` → `bun run db:migrate`.

## Deploy on Vercel (two projects from the same repo)
- **Server**: Root Directory `server`; env: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAILS`, `CLIENT_URL`, optionally `DEMO_MODE`. (`vercel.json` uses the Bun runtime and the Hono adapter in `api/index.ts`.)
- **Client**: Root Directory `client`, Vite framework; env: `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Enable "Include source files outside of the Root Directory" so `shared` is available to both.

## Design notes
- Auth: Supabase Auth on the client; the server verifies the JWT (`auth.getUser`) and auto-creates a `profiles` row (role `customer`, or `admin` if the email is in `ADMIN_EMAILS`).
- Authorization: roles hold a list of permissions (`shared/src/permissions.ts`); routes use `requireAny(...)`.
- DB connection: `postgres-js` with `prepare: false` (required for the Transaction Pooler).
- Double-booking protection: booking creation runs in a transaction with a global `pg_advisory_xact_lock` (fine for an MVP; switch to per-resource locks or an exclusion constraint at larger scale).
  Staff status changes use the same lock: moving a booking from `cancelled` / `completed` / `no_show` back to `pending` / `confirmed` re-checks the slot first and fails with 409 if another active booking took it (`changeBookingStatus` in `server/src/routes/bookings.ts`).
- Cancellation deadline: **Master Data → Business → Cancellation deadline (hours before start)**. Customers can cancel up to that many hours before a booking starts (`0` = until it starts); staff can always cancel. The rule lives in `shared/src/booking-rules.ts`, so the server enforces it and the web app hides the button and says why.
- Migrations: run `bun run db:migrate` **before** deploying a server version that needs a new column (e.g. `cancel_deadline_hours`), otherwise queries on that table fail.
- UI: shadcn/ui-style components written by hand (Tailwind v4); `components.json` is present so `bunx shadcn add <component>` works.
