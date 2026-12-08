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
   bun run db:seed                                  # roles + settings
   bun run --filter @mb/server db:seed -- --demo    # optional sample data
   ```
5. Run: `bun run dev` (server :3000, client :5173) and sign in with a demo account below.

## Accounts
Accounts are **not** created from the web app (no sign-up page). The server still exposes `POST /api/admin/users` and `PUT /api/admin/users/:id` (permission `user:manage`), but the web client does not use them.
- `bun run db:seed` creates demo accounts (dev only, skipped when `NODE_ENV=production`; password from `SEED_PASSWORD`):
  `admin@example.com`, `staff@example.com`, `customer1@example.com`, `customer2@example.com`.
- Real accounts: create/edit/delete them in the **Supabase Dashboard → Authentication → Users**. On first login a `profiles` row is created automatically (role `customer`, or `admin` if the email is in `ADMIN_EMAILS`). To change a role or deactivate a user, edit the `profiles` table in **Table Editor**.
- Recommended: in Supabase **Authentication → Sign In / Providers**, turn off "Allow new users to sign up" so nobody can self-register through the public API.
- The **User Management** page in the app is a *simulation*: changes live only in browser memory and vanish on refresh. A note is shown on the page.

Changing the schema: edit `server/src/db/schema.ts` → `bun run db:generate` → `bun run db:migrate`.

## Deploy on Vercel (two projects from the same repo)
- **Server**: Root Directory `server`; env: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAILS`, `CLIENT_URL`. (`vercel.json` uses the Bun runtime and the Hono adapter in `api/index.ts`.)
- **Client**: Root Directory `client`, Vite framework; env: `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Enable "Include source files outside of the Root Directory" so `shared` is available to both.

## Design notes
- Auth: Supabase Auth on the client; the server verifies the JWT (`auth.getUser`) and auto-creates a `profiles` row (role `customer`, or `admin` if the email is in `ADMIN_EMAILS`).
- Authorization: roles hold a list of permissions (`shared/src/permissions.ts`); routes use `requireAny(...)`.
- DB connection: `postgres-js` with `prepare: false` (required for the Transaction Pooler).
- Double-booking protection: booking creation runs in a transaction with a global `pg_advisory_xact_lock` (fine for an MVP; switch to per-resource locks or an exclusion constraint at larger scale).
- UI: shadcn/ui-style components written by hand (Tailwind v4); `components.json` is present so `bunx shadcn add <component>` works.
