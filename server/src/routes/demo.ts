import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { DEMO_ACCOUNTS, DEMO_KEYS } from "../shared";
import { env } from "../env";
import { notFound, tooManyRequests } from "../lib/errors";
import { createRateLimiter } from "../lib/rate-limit";
import { supabaseAdmin } from "../lib/supabase";

const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 });

/**
 * One-click demo logins without any shared password:
 * the server asks Supabase for a magic-link token for an allow-listed demo email and returns only the
 * token hash. The client exchanges it with `supabase.auth.verifyOtp`, which creates a normal session.
 * No email is sent and no password exists anywhere. Everything here is a 404 unless DEMO_MODE=true.
 */
export const demo = new Hono()
  .get("/status", (c) => c.json({ enabled: env.DEMO_MODE }))
  .post("/login", zValidator("json", z.object({ account: z.enum(DEMO_KEYS) })), async (c) => {
    if (!env.DEMO_MODE) throw notFound();
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!limiter.allow(ip)) throw tooManyRequests();

    const account = DEMO_ACCOUNTS.find((a) => a.key === c.req.valid("json").account)!;
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: account.email });
    const tokenHash = data?.properties?.hashed_token;
    if (error || !tokenHash) {
      console.error("demo login failed", error?.message);
      throw notFound("Demo account is not available. Run the seeder first.");
    }
    return c.json({ tokenHash });
  });
