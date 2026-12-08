import { handle } from "hono/vercel";
import { app } from "../src/app";

// Web-standard handlers (Request -> Response). Do not set `config.runtime = "nodejs"`:
// that makes Vercel pass Node-style req/res objects, which Hono cannot read.
const handler = handle(app);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
export const HEAD = handler;
