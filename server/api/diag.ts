// TEMPORARY: diagnoses which dependencies fail to resolve inside the deployed function.
// Delete this file once the deployment works.
const probes: Record<string, () => Promise<unknown>> = {
  hono: () => import("hono"),
  "hono/vercel": () => import("hono/vercel"),
  zod: () => import("zod"),
  "drizzle-orm": () => import("drizzle-orm"),
  postgres: () => import("postgres"),
  "@supabase/supabase-js": () => import("@supabase/supabase-js"),
  "@hono/zod-validator": () => import("@hono/zod-validator"),
  "../src/shared (relative)": () => import("../src/shared"),
};

export async function GET() {
  const result: Record<string, string> = {};
  for (const [name, load] of Object.entries(probes)) {
    try {
      await load();
      result[name] = "ok";
    } catch (e) {
      result[name] = `FAIL: ${e instanceof Error ? e.message : JSON.stringify(e)}`;
    }
  }
  const v = process.versions as Record<string, string | undefined>;
  return Response.json({ runtime: v.bun ? `bun ${v.bun}` : `node ${v.node}`, result });
}
