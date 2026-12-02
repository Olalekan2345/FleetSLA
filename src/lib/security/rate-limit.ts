/**
 * Fixed-window rate limiter (in-memory). Suitable for a single instance.
 * For multi-instance deployments replace the store with Redis/Upstash; the
 * interface stays the same (see docs/SECURITY.md).
 */
import { HttpError } from "@/lib/auth/context";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; remaining: number; resetAt: number } {
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (buckets.size > 50_000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  return { ok: b.count <= limit, remaining: Math.max(0, limit - b.count), resetAt: b.resetAt };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function enforceRateLimit(req: Request, scope: string, limit: number, windowMs: number, identity?: string) {
  const r = checkRateLimit(`${scope}:${identity ?? clientIp(req)}`, limit, windowMs);
  if (!r.ok) throw new HttpError(429, "Too many requests, slow down");
}

export function _resetRateLimitsForTests() {
  buckets.clear();
}
