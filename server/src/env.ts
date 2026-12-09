import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  ADMIN_EMAILS: z.string().default(""),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  // Enables one-click demo logins (POST /api/demo/login) and the demo-account write guards.
  DEMO_MODE: z.string().default("false").transform((v) => v.trim().toLowerCase() === "true"),
  PORT: z.coerce.number().default(3000),
});

export const env = schema.parse(process.env);
export const adminEmails = env.ADMIN_EMAILS.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
