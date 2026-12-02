import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, isAdmin, type AuthContext } from "@/lib/auth/context";
import { decryptSecret, encryptSecret, randomSecret } from "@/lib/security/crypto";
import { assertUrlShape, UnsafeUrlError } from "@/lib/security/ssrf";
import { restTelemetryProvider } from "@/lib/evidence/providers";
import { addEvidence } from "./evidence";
import type { Prisma } from "@/generated/prisma/client";

export const createIntegrationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("rest_telemetry"),
    name: z.string().trim().min(2).max(80),
    url: z.string().max(512),
    bearerToken: z.string().max(4096).optional().default(""),
  }),
  z.object({ kind: z.literal("webhook"), name: z.string().trim().min(2).max(80) }),
]);

export async function createIntegration(ctx: AuthContext & { activeOrgId: string }, raw: unknown) {
  if (!isAdmin(ctx, ctx.activeOrgId)) throw new HttpError(403, "Only admins manage integrations");
  const input = createIntegrationSchema.parse(raw);
  let secretPlain: string | null = null;
  let config: Record<string, unknown> = { createdById: ctx.userId };
  let secretEncrypted: string | null = null;
  if (input.kind === "rest_telemetry") {
    try {
      const url = assertUrlShape(input.url);
      config = { ...config, url: url.toString(), host: url.hostname };
    } catch (e) {
      if (e instanceof UnsafeUrlError) throw new HttpError(400, e.message);
      throw e;
    }
    if (input.bearerToken) secretEncrypted = encryptSecret(input.bearerToken);
  } else {
    secretPlain = randomSecret();
    secretEncrypted = encryptSecret(secretPlain);
  }
  const integration = await db.integration.create({
    data: { orgId: ctx.activeOrgId, kind: input.kind, name: input.name, config: config as Prisma.InputJsonValue, secretEncrypted },
  });
  await recordAudit({ type: "INTEGRATION_CHANGED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "integration", entityId: integration.id, reference: `created ${input.kind}` });
  // The webhook signing secret is shown exactly once.
  return { integration, webhookSecret: secretPlain };
}

function systemContext(orgId: string, userId: string, integrationId: string) {
  return {
    userId,
    wallet: `system:integration:${integrationId}`,
    displayName: null,
    memberships: [{ orgId, orgName: "", role: "FLEET_OPERATOR" as const, kind: "" }],
    orgIds: [orgId],
    activeOrgId: orgId,
  };
}

export async function pullRestTelemetry(ctx: AuthContext & { activeOrgId: string }, integrationId: string, shipmentId: string) {
  const integration = await db.integration.findFirst({ where: { id: integrationId, orgId: { in: ctx.orgIds }, kind: "rest_telemetry", enabled: true } });
  if (!integration) throw new HttpError(404, "Integration not found");
  const cfg = integration.config as { url: string };
  const token = integration.secretEncrypted ? decryptSecret(integration.secretEncrypted) : null;
  try {
    const items = await restTelemetryProvider.normalize({ url: cfg.url, bearerToken: token });
    const created = await addEvidence(ctx, shipmentId, items);
    await db.integration.update({ where: { id: integrationId }, data: { lastSyncAt: new Date(), lastError: null } });
    return created;
  } catch (err) {
    await db.integration.update({ where: { id: integrationId }, data: { lastError: String((err as Error).message ?? err).slice(0, 300) } });
    if (err instanceof UnsafeUrlError) throw new HttpError(400, err.message);
    throw err;
  }
}

export async function webhookIngest(integrationId: string, deliveryId: string, items: Parameters<typeof addEvidence>[2], shipmentId: string) {
  const integration = await db.integration.findUnique({ where: { id: integrationId } });
  if (!integration || integration.kind !== "webhook" || !integration.enabled) throw new HttpError(404, "Unknown webhook");
  const createdBy = (integration.config as { createdById?: string }).createdById;
  if (!createdBy) throw new HttpError(500, "Integration misconfigured");
  // Idempotency: the delivery id is unique per integration.
  try {
    await db.webhookDelivery.create({ data: { integrationId, deliveryId, status: "processing" } });
  } catch {
    return { duplicate: true as const };
  }
  try {
    const ctx = systemContext(integration.orgId, createdBy, integrationId);
    const created = await addEvidence(ctx, shipmentId, items);
    await db.webhookDelivery.update({ where: { integrationId_deliveryId: { integrationId, deliveryId } }, data: { status: "accepted" } });
    await db.integration.update({ where: { id: integrationId }, data: { lastSyncAt: new Date(), lastError: null } });
    return { duplicate: false as const, created };
  } catch (err) {
    await db.webhookDelivery.update({ where: { integrationId_deliveryId: { integrationId, deliveryId } }, data: { status: `rejected: ${String((err as Error).message).slice(0, 100)}` } });
    throw err;
  }
}

export async function webhookSecret(integrationId: string): Promise<string | null> {
  const integration = await db.integration.findUnique({ where: { id: integrationId } });
  if (!integration?.secretEncrypted || integration.kind !== "webhook") return null;
  return decryptSecret(integration.secretEncrypted);
}
