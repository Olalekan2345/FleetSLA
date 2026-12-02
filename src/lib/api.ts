import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "@/lib/auth/context";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  if (err instanceof ZodError) {
    return json({ error: "Validation failed", issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, 400);
  }
  console.error("[api] unhandled error", err);
  return json({ error: "Internal error" }, 500);
}

/** Wrap a route handler so thrown HttpError / ZodError become proper responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

/**
 * Idempotency for mutating requests. Clients send `Idempotency-Key`; a repeated
 * key from the same org/route returns the stored response instead of re-executing.
 */
export async function withIdempotency(
  req: Request,
  scope: string,
  run: () => Promise<{ status: number; body: unknown }>,
): Promise<Response> {
  const clientKey = req.headers.get("idempotency-key");
  if (!clientKey) {
    const r = await run();
    return json(r.body, r.status);
  }
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(clientKey)) throw new HttpError(400, "Invalid Idempotency-Key");
  const key = `${scope}:${clientKey}`;
  const existing = await db.idempotencyRecord.findUnique({ where: { key } });
  if (existing) return json(existing.response, existing.statusCode);
  const r = await run();
  if (r.status < 500) {
    await db.idempotencyRecord
      .create({ data: { key, statusCode: r.status, response: r.body as Prisma.InputJsonValue } })
      .catch(() => undefined); // concurrent duplicate: first writer wins
  }
  return json(r.body, r.status);
}

export async function readJson(req: Request, maxBytes = 256 * 1024): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new HttpError(413, "Request body too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request body too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
}
