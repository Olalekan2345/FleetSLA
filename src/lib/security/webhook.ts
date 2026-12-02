/**
 * Signed webhook verification.
 *
 * Senders compute: signature = hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))
 * and send headers:
 *   X-FleetSLA-Timestamp: unix seconds
 *   X-FleetSLA-Signature: v1=<hex>
 *   X-FleetSLA-Delivery: unique delivery id (idempotency)
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_TOLERANCE_SECONDS = 300;

export function signWebhook(secret: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export function verifyWebhookSignature(params: {
  secret: string;
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  now?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { secret, rawBody, timestampHeader, signatureHeader } = params;
  if (!timestampHeader || !signatureHeader) return { ok: false, reason: "Missing signature headers" };
  const ts = Number(timestampHeader);
  if (!Number.isInteger(ts)) return { ok: false, reason: "Invalid timestamp" };
  const now = params.now ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, reason: "Timestamp outside tolerance" };
  const provided = signatureHeader.startsWith("v1=") ? signatureHeader.slice(3) : "";
  if (!/^[0-9a-f]{64}$/.test(provided)) return { ok: false, reason: "Malformed signature" };
  const expected = signWebhook(secret, ts, rawBody);
  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "Signature mismatch" };
  return { ok: true };
}
