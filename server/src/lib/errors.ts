import { HTTPException } from "hono/http-exception";

export const badRequest = (m: string) => new HTTPException(400, { message: m });
export const unauthorized = (m = "Unauthorized") => new HTTPException(401, { message: m });
export const forbidden = (m = "Forbidden") => new HTTPException(403, { message: m });
export const notFound = (m = "Data not found") => new HTTPException(404, { message: m });
export const conflict = (m: string) => new HTTPException(409, { message: m });

export function pgErrorCode(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code ?? err?.cause?.code;
}
export const tooManyRequests = (m = "Too many requests, try again shortly") => new HTTPException(429, { message: m });
