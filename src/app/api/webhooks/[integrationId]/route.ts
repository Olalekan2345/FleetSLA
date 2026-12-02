import { z } from "zod";
import { handler, json } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { verifyWebhookSignature } from "@/lib/security/webhook";
import { webhookIngest, webhookSecret } from "@/lib/services/integrations";
import { webhookProvider, type WebhookPayload } from "@/lib/evidence/providers";
import { EVIDENCE_TYPES } from "@/lib/evidence/types";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const MAX_BODY = 512 * 1024;

const payloadSchema = z.object({
  shipment_id: z.string().min(3).max(80),
  evidence_type: z.enum(EVIDENCE_TYPES),
  captured_at: z.string().max(40).optional(),
  summary: z.string().max(1500).optional(),
  readings: z
    .array(z.object({ timestamp: z.string().max(40), temperature_c: z.number().optional(), lat: z.number().optional(), lng: z.number().optional() }))
    .max(20_000)
    .optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const POST = handler(async (req: Request, { params }: { params: Promise<{ integrationId: string }> }) => {
  const { integrationId } = await params;
  enforceRateLimit(req, `webhook:${integrationId}`, 120, 60_000);
  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new HttpError(413, "Payload too large");
  const secret = await webhookSecret(integrationId);
  if (!secret) throw new HttpError(404, "Unknown webhook");
  const check = verifyWebhookSignature({
    secret,
    rawBody: raw,
    timestampHeader: req.headers.get("x-fleetsla-timestamp"),
    signatureHeader: req.headers.get("x-fleetsla-signature"),
  });
  if (!check.ok) throw new HttpError(401, check.reason);
  const deliveryId = req.headers.get("x-fleetsla-delivery");
  if (!deliveryId || !/^[A-Za-z0-9_.:-]{6,128}$/.test(deliveryId)) throw new HttpError(400, "X-FleetSLA-Delivery header required");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
  const payload = payloadSchema.parse(parsed) as WebhookPayload;
  const items = await webhookProvider.normalize({ rawBody: raw, payload, deliveryId });
  const result = await webhookIngest(integrationId, deliveryId, items, payload.shipment_id);
  if (result.duplicate) return json({ status: "duplicate", deliveryId }, 200);
  return json({ status: "accepted", evidence: result.created.map((e) => e.evidenceKey) }, 202);
});
