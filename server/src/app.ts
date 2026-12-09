import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { env } from "./env";
import { admin } from "./routes/admin";
import { bookings } from "./routes/bookings";
import { catalog } from "./routes/catalog";
import { dashboard } from "./routes/dashboard";
import { demo } from "./routes/demo";
import { master } from "./routes/master";
import { me } from "./routes/me";

export const app = new Hono()
  .use(logger())
  .use("*", cors({
    origin: env.CLIENT_URL.split(",").map((s) => s.trim()),
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }))
  .get("/", (c) => c.json({ name: "multi-booking api", ok: true }))
  .get("/api/health", (c) => c.json({ ok: true }))
  .route("/api/catalog", catalog)
  .route("/api/demo", demo)
  .route("/api/me", me)
  .route("/api/bookings", bookings)
  .route("/api/dashboard", dashboard)
  .route("/api/master", master)
  .route("/api/admin", admin)
  .notFound((c) => c.json({ error: "Not found" }, 404))
  .onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "Internal server error" }, 500);
  });

export type AppType = typeof app;
