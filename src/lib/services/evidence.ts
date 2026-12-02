import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, type AuthContext } from "@/lib/auth/context";
import { assertPartyWriter, getShipmentForUser } from "@/lib/tenancy";
import { getStorage } from "@/lib/storage";
import { sha256Hex } from "@/lib/hashing";
import { DEFAULT_CLASSIFICATION, IMAGE_EVIDENCE_TYPES, MAX_SUMMARY_CHARS } from "@/lib/evidence/types";
import type { NormalizedEvidence } from "@/lib/evidence/providers";
import type { DataClassification, Prisma } from "@/generated/prisma/client";

const OPEN_STATES = ["DRAFT", "CREATED", "IN_TRANSIT", "DELIVERED"];

function evidenceKey(type: string, hash: string) {
  return `ev-${type.toLowerCase().replace(/_/g, "").slice(0, 10)}-${hash.slice(0, 12)}`;
}

export async function addEvidence(
  ctx: AuthContext & { activeOrgId: string },
  shipmentId: string,
  items: NormalizedEvidence[],
  opts: { summary?: string; classification?: DataClassification; metadata?: Record<string, unknown> } = {},
) {
  const shipment = await getShipmentForUser(ctx, shipmentId);
  assertPartyWriter(ctx, shipment.sla);
  if (!OPEN_STATES.includes(shipment.status)) throw new HttpError(409, "Evidence collection is locked for this shipment");
  const storage = getStorage();
  const created = [];
  for (const item of items) {
    const summary = (opts.summary?.trim() || item.suggestedSummary || "").slice(0, MAX_SUMMARY_CHARS);
    let contentHash: string;
    let storageReference: string | null = null;
    let sizeBytes: number | null = null;
    if (item.bytes) {
      const stored = await storage.put({ orgId: ctx.activeOrgId, bytes: item.bytes, contentType: item.mimeType ?? "application/octet-stream" });
      contentHash = stored.contentHash;
      storageReference = stored.storageReference;
      sizeBytes = stored.sizeBytes;
    } else {
      contentHash = sha256Hex(item.sourceReference ?? summary);
    }
    const dupe = await db.evidence.findUnique({ where: { shipmentId_contentHash: { shipmentId, contentHash } } });
    if (dupe) throw new HttpError(409, "This exact evidence has already been added to the shipment");
    const classification = opts.classification ?? DEFAULT_CLASSIFICATION[item.type];
    // Only PUBLIC evidence gets a URI validators can fetch. Images additionally need a public base URL.
    let publicUri = item.publicUri;
    if (!publicUri && classification === "PUBLIC" && IMAGE_EVIDENCE_TYPES.includes(item.type) && process.env.EVIDENCE_PUBLIC_BASE_URL) {
      publicUri = `${process.env.EVIDENCE_PUBLIC_BASE_URL.replace(/\/$/, "")}/${ctx.activeOrgId}/${contentHash}`;
    }
    if (classification !== "PUBLIC") publicUri = null;
    const ev = await db.$transaction(async (tx) => {
      const e = await tx.evidence.create({
        data: {
          shipmentId,
          evidenceKey: evidenceKey(item.type, contentHash),
          type: item.type,
          source: item.source,
          sourceReference: item.sourceReference,
          capturedAt: item.capturedAt,
          contentHash,
          mimeType: item.mimeType,
          sizeBytes,
          metadata: { ...item.metadata, ...(opts.metadata ?? {}) } as Prisma.InputJsonValue,
          verificationState: item.bytes ? "HASH_VERIFIED" : "RECEIVED",
          classification,
          submitterUserId: ctx.userId,
          submitterWallet: ctx.wallet,
          storageReference,
          publicUri,
          summary: classification === "PRIVATE_OFFCHAIN" ? "" : summary,
        },
      });
      if (item.readings.length) {
        await tx.telemetryReading.createMany({
          data: item.readings.map((r) => ({
            shipmentId,
            evidenceId: e.id,
            kind: r.kind,
            recordedAt: r.recordedAt,
            temperature: r.temperature ?? null,
            lat: r.lat ?? null,
            lng: r.lng ?? null,
          })),
        });
      }
      await recordAudit(
        { type: "EVIDENCE_ADDED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "shipment", entityId: shipmentId, reference: `${item.type} ${e.evidenceKey}`, metadata: { contentHash, source: item.source } },
        tx,
      );
      return e;
    });
    created.push(ev);
  }
  return created;
}

export async function evidenceChainCall(ctx: AuthContext, evidenceId: string) {
  const ev = await db.evidence.findUnique({ where: { id: evidenceId } });
  if (!ev) throw new HttpError(404, "Evidence not found");
  const shipment = await getShipmentForUser(ctx, ev.shipmentId);
  assertPartyWriter(ctx, shipment.sla);
  if (ev.verificationState === "REGISTERED_ON_CHAIN") throw new HttpError(409, "Already registered");
  const systemIngested = ev.submitterWallet.startsWith("system:integration:");
  if (systemIngested) {
    // Integration evidence belongs to the org that owns the integration; any writer of that org may register it.
    const integrationId = ev.submitterWallet.slice("system:integration:".length);
    const integration = await db.integration.findUnique({ where: { id: integrationId } });
    if (!integration || !ctx.orgIds.includes(integration.orgId)) throw new HttpError(403, "Evidence was ingested by another organization");
  } else if (ev.submitterWallet !== ctx.wallet) {
    throw new HttpError(403, "Evidence must be registered from the wallet that submitted it");
  }
  if (["DRAFT", "EVIDENCE_LOCKED", "FINALIZED", "DISPUTED", "RESOLVED"].includes(shipment.status)) {
    throw new HttpError(409, shipment.status === "DRAFT" ? "Create the shipment on GenLayer first" : "Evidence collection is closed");
  }
  if (ev.storageReference) {
    const ok = await getStorage().verify(ev.storageReference, ev.contentHash);
    if (!ok) throw new HttpError(409, "Stored evidence no longer matches its hash");
  }
  const capturedAt = ev.capturedAt ? ev.capturedAt.toISOString().replace(/\.\d{3}Z$/, "Z") : "";
  const summary = ev.classification === "PRIVATE_OFFCHAIN" ? "" : ev.summary;
  return {
    method: "register_evidence" as const,
    args: [shipment.id, ev.evidenceKey, ev.type, ev.contentHash, ev.publicUri ?? "", capturedAt, summary],
    entityType: "evidence" as const,
    entityId: ev.id,
  };
}
