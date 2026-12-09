/**
 * Tests the demo write guard (notInDemo) and the isDemo flag without touching Supabase or the database.
 * It lives next to the integration tests only because importing the middleware needs the env vars
 * (the DB client is created lazily and never queried here). Skipped when they are missing.
 */
import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";

const enabled = ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].every((k) => !!process.env[k]);
const { env } = enabled ? await import("../env") : ({} as typeof import("../env"));
const { isDemoUser, notInDemo } = enabled ? await import("./auth") : ({} as typeof import("./auth"));

function appFor(email: string) {
  return new Hono()
    .use(async (c, next) => { c.set("user" as never, { email } as never); await next(); })
    .put("/protected", notInDemo as never, (c) => c.json({ ok: true }))
    .onError((e, c) => (e instanceof HTTPException ? c.json({ error: e.message }, e.status) : c.json({ error: "boom" }, 500)));
}
const put = (email: string) => appFor(email).request("/protected", { method: "PUT" });

describe.skipIf(!enabled)("demo write guard", () => {
  test("demo mode on: demo accounts are rejected with 403, everyone else passes", async () => {
    const prev = env.DEMO_MODE;
    env.DEMO_MODE = true;
    try {
      for (const email of ["admin@example.com", "staff@example.com", "customer1@example.com", "customer2@example.com", "ADMIN@example.com"]) {
        const r = await put(email);
        expect(r.status, email).toBe(403);
        expect(await r.json()).toEqual({ error: "Disabled in the demo" });
      }
      expect((await put("owner@mycompany.test")).status).toBe(200);
      expect(isDemoUser({ email: "admin@example.com" })).toBe(true);
      expect(isDemoUser({ email: "owner@mycompany.test" })).toBe(false);
    } finally { env.DEMO_MODE = prev; }
  });

  test("demo mode off: nobody is restricted, even the demo emails, and nobody is flagged as demo", async () => {
    const prev = env.DEMO_MODE;
    env.DEMO_MODE = false;
    try {
      expect((await put("admin@example.com")).status).toBe(200);
      expect(isDemoUser({ email: "admin@example.com" })).toBe(false);
    } finally { env.DEMO_MODE = prev; }
  });
});
