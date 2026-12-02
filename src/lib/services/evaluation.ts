import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, type AuthContext } from "@/lib/auth/context";
import { assertPartyWriter, getShipmentForUser } from "@/lib/tenancy";
import { evaluateRule, measure, type EngineEvidence, type EngineReading, type Measurement } from "@/lib/engine/deterministic";
import type { LatLng } from "@/lib/engine/geo";
import type { Operator } from "@/lib/engine/metrics";
import { getGenLayerConfig } from "@/config/genlayer";
import type { Prisma } from "@/generated/prisma/client";

export async function loadEngineInputs(shipmentId: string) {
  const [evidence, readings] = await Promise.all([
    db.evidence.findMany({ where: { shipmentId } }),
    db.telemetryReading.findMany({ where: { shipmentId }, orderBy: { recordedAt: "asc" }, include: { evidence: { select: { evidenceKey: true } } } }),
  ]);
  const engineEvidence: EngineEvidence[] = evidence.map((e) => ({
    evidenceKey: e.evidenceKey,
    type: e.type,
    contentHash: e.contentHash,
    capturedAt: e.capturedAt,
    metadata: (e.metadata as Record<string, unknown> | null) ?? null,
    registeredOnChain: e.verificationState === "REGISTERED_ON_CHAIN",
  }));
  const engineReadings: EngineReading[] = readings.map((r) => ({
    evidenceKey: r.evidence.evidenceKey,
    kind: r.kind as "TEMPERATURE" | "GPS",
    recordedAt: r.recordedAt,
    temperature: r.temperature,
    lat: r.lat,
    lng: r.lng,
  }));
  return { engineEvidence, engineReadings };
}

export interface MeasurementPlan extends Measurement {
  conditionId: string;
  title: string;
  previewOutcome: string;
  args: (string | number)[];
  alreadyRecorded: boolean;
}

/** Compute measurements for every deterministic condition (does not write anything). */
export async function planMeasurements(ctx: AuthContext, shipmentId: string): Promise<MeasurementPlan[]> {
  const s = await getShipmentForUser(ctx, shipmentId);
  const { engineEvidence, engineReadings } = await loadEngineInputs(shipmentId);
  const evals = await db.conditionEvaluation.findMany({ where: { shipmentId } });
  const sla = s.sla;
  const destination: LatLng | null = sla.destinationLat != null && sla.destinationLng != null ? { lat: sla.destinationLat, lng: sla.destinationLng } : null;
  const route = (sla.approvedRoute as LatLng[] | null) ?? null;
  const plans: MeasurementPlan[] = [];
  for (const c of sla.conditions) {
    if (c.conditionType !== "DETERMINISTIC" || !c.metric || !c.operator) continue;
    const m = measure(
      { conditionKey: c.conditionKey, metric: c.metric, operator: c.operator as Operator, thresholdA: c.thresholdA ?? "", thresholdB: c.thresholdB ?? "", maxGapMinutes: c.maxGapMinutes },
      { startedAt: s.startedAt, deliveredAt: s.deliveredAt, destination, approvedRoute: route },
      engineEvidence,
      engineReadings,
    );
    const preview = evaluateRule(c.operator as Operator, c.thresholdA ?? "", c.thresholdB ?? "", Number(m.observedLow || 0), Number(m.observedHigh || 0), m.sampleCount);
    plans.push({
      ...m,
      conditionId: c.id,
      title: c.title,
      previewOutcome: preview,
      args: [s.id, c.conditionKey, m.observedLow, m.observedHigh, m.sampleCount, m.sourceEvidenceKeys.join(","), m.inputHash],
      alreadyRecorded: evals.some((e) => e.conditionId === c.id && e.status !== "NOT_EVALUATED"),
    });
  }
  return plans;
}

export async function measurementChainCall(ctx: AuthContext, shipmentId: string, conditionId: string) {
  const s = await getShipmentForUser(ctx, shipmentId);
  assertPartyWriter(ctx, s.sla);
  if (s.status !== "EVIDENCE_LOCKED") throw new HttpError(409, "Lock evidence collection before evaluating");
  const plan = (await planMeasurements(ctx, shipmentId)).find((p) => p.conditionId === conditionId);
  if (!plan) throw new HttpError(404, "Not a deterministic condition of this SLA");
  if (plan.alreadyRecorded) throw new HttpError(409, "Already evaluated on-chain");
  // Keep the computation detail off-chain for audit (inputs → hash).
  await db.conditionEvaluation.upsert({
    where: { shipmentId_conditionId: { shipmentId, conditionId } },
    create: { shipmentId, conditionId, method: "DETERMINISTIC", status: "NOT_EVALUATED", inputHash: plan.inputHash, inputDetail: { notes: plan.notes, sources: plan.sourceEvidenceKeys } as Prisma.InputJsonValue },
    update: { inputHash: plan.inputHash, inputDetail: { notes: plan.notes, sources: plan.sourceEvidenceKeys } as Prisma.InputJsonValue },
  });
  return { method: "record_measurement" as const, args: plan.args, entityType: "shipment" as const, entityId: shipmentId };
}

/** Create the off-chain adjudication record and return the call the user will sign. */
export async function prepareAdjudication(ctx: AuthContext & { activeOrgId: string }, shipmentId: string, conditionId: string) {
  const s = await getShipmentForUser(ctx, shipmentId);
  assertPartyWriter(ctx, s.sla);
  if (s.status !== "EVIDENCE_LOCKED") throw new HttpError(409, "Lock evidence collection before requesting adjudication");
  const cond = s.sla.conditions.find((c) => c.id === conditionId);
  if (!cond || cond.conditionType !== "JUDGMENT") throw new HttpError(400, "Only judgment conditions are adjudicated by GenLayer");
  const active = await db.adjudication.findFirst({ where: { shipmentId, conditionId, status: { in: ["CONSENSUS_PENDING", "DECIDED", "FINALIZED"] } } });
  if (active) throw new HttpError(409, "This condition already has an adjudication");
  const evidence = await db.evidence.findMany({ where: { shipmentId, verificationState: "REGISTERED_ON_CHAIN" }, orderBy: { registeredAt: "asc" } });
  const adj = await db.adjudication.create({
    data: {
      shipmentId,
      conditionId,
      question: `Under the clause "${cond.title}", did shipment ${s.reference || s.id} comply?`,
      clause: cond.clause ?? "",
      evidenceSnapshot: evidence.map((e) => ({ key: e.evidenceKey, type: e.type, hash: e.contentHash, uri: e.publicUri, summary: e.summary })) as Prisma.InputJsonValue,
      network: getGenLayerConfig().network.id,
      requestedById: ctx.userId,
    },
  });
  await recordAudit({ type: "ADJUDICATION_REQUESTED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "adjudication", entityId: adj.id, reference: cond.conditionKey });
  return { method: "request_adjudication" as const, args: [shipmentId, cond.conditionKey], entityType: "adjudication" as const, entityId: adj.id };
}
