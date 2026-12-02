/**
 * Chain sync service. Reads authoritative state from the FleetSLARegistry and
 * overwrites the cached copy in PostgreSQL. When cache and chain disagree,
 * the chain wins — always.
 */
import { db } from "@/lib/db";
import { getGenLayerConfig } from "@/config/genlayer";
import { tryReadContract } from "./client";
import type { EvaluationStatus, Prisma, ShipmentStatus, SlaStatus } from "@/generated/prisma/client";

export interface ChainCondition {
  condition_id: string;
  title: string;
  condition_type: string;
  clause: string;
  severity: string;
}

export interface ChainSla {
  sla_id: string;
  shipper: string;
  carrier: string;
  terms_hash: string;
  status: "PROPOSED" | "ACTIVE" | "CANCELLED";
  created_ts: number;
  accepted_ts: number;
  conditions: ChainCondition[];
}

export interface ChainResult {
  condition_id: string;
  method: "DETERMINISTIC" | "GENLAYER";
  outcome: "COMPLIANT" | "BREACH" | "INSUFFICIENT_EVIDENCE";
  reason_code: string;
  summary: string;
  evidence_used: string[];
  observed_low: string;
  observed_high: string;
  sample_count: number;
  input_hash: string;
  confidence_bp: number;
  web_facts: unknown[];
  requested_by: string;
  evaluated_ts: number;
}

export interface ChainEvidence {
  evidence_id: string;
  evidence_type: string;
  content_hash: string;
  uri: string;
  captured_at: string;
  summary: string;
  submitter: string;
  registered_ts: number;
}

export interface ChainShipment {
  shipment_id: string;
  sla_id: string;
  status: string;
  started_ts: number;
  delivered_ts: number;
  locked_ts: number;
  final_outcome: string;
  consequences: { condition_id: string; consequence: string; amount: string; currency: string }[];
  finalized_ts: number;
  dispute_statement_hash: string;
  evidence: ChainEvidence[];
  results: ChainResult[];
}

const ts = (s: number) => (s > 0 ? new Date(s * 1000) : null);

export function outcomeToStatus(outcome: string): EvaluationStatus {
  if (outcome === "COMPLIANT") return "PASS";
  if (outcome === "BREACH") return "FAIL";
  if (outcome === "INSUFFICIENT_EVIDENCE") return "INSUFFICIENT_EVIDENCE";
  return "NOT_EVALUATED";
}

export async function syncSla(slaId: string): Promise<ChainSla | null> {
  const chain = await tryReadContract<ChainSla>("get_sla", [slaId]);
  if (!chain) return null;
  const cfg = getGenLayerConfig();
  const local = await db.sla.findUnique({ where: { id: slaId } });
  if (!local) return chain;
  if (chain.terms_hash !== local.termsHash) {
    // Chain is authoritative; surface the conflict instead of silently "fixing" either side.
    console.warn(`[sync] SLA ${slaId}: chain terms hash differs from cached terms`);
  }
  await db.sla.update({
    where: { id: slaId },
    data: {
      status: chain.status as SlaStatus,
      chainStatus: chain.status,
      chainNetwork: cfg.network.id,
      chainContract: cfg.contractAddress,
      carrierWallet: chain.carrier.toLowerCase(),
      shipperWallet: chain.shipper.toLowerCase(),
      termsHash: chain.terms_hash,
      chainSyncedAt: new Date(),
    },
  });
  return chain;
}

export async function syncShipment(shipmentId: string): Promise<ChainShipment | null> {
  const chain = await tryReadContract<ChainShipment>("get_shipment", [shipmentId]);
  if (!chain) return null;
  const local = await db.shipment.findUnique({
    where: { id: shipmentId },
    include: { sla: { include: { conditions: true } }, evidence: true },
  });
  if (!local) return chain;

  await db.$transaction(async (tx) => {
    await tx.shipment.update({
      where: { id: shipmentId },
      data: {
        status: chain.status as ShipmentStatus,
        chainStatus: chain.status,
        startedAt: ts(chain.started_ts),
        deliveredAt: ts(chain.delivered_ts),
        lockedAt: ts(chain.locked_ts),
        finalizedAt: ts(chain.finalized_ts),
        finalOutcome: chain.final_outcome || null,
        consequences: chain.final_outcome ? (chain.consequences as unknown as Prisma.InputJsonValue) : undefined,
        chainSyncedAt: new Date(),
      },
    });

    const byKey = new Map(local.evidence.map((e) => [e.evidenceKey, e]));
    for (const ce of chain.evidence) {
      const le = byKey.get(ce.evidence_id);
      if (!le) continue; // registered by the counterparty's own FleetSLA instance or directly; listed from chain in UI
      const matches = le.contentHash === ce.content_hash;
      await tx.evidence.update({
        where: { id: le.id },
        data: {
          verificationState: matches ? "REGISTERED_ON_CHAIN" : "REJECTED",
          registeredAt: ts(ce.registered_ts),
        },
      });
    }

    const condByKey = new Map(local.sla.conditions.map((c) => [c.conditionKey, c]));
    for (const r of chain.results) {
      const cond = condByKey.get(r.condition_id);
      if (!cond) continue;
      const data = {
        status: outcomeToStatus(r.outcome),
        method: r.method,
        observedLow: r.observed_low || null,
        observedHigh: r.observed_high || null,
        sampleCount: r.sample_count,
        inputHash: r.input_hash || null,
        reasonCode: r.reason_code,
        summary: r.summary || null,
        evidenceUsed: r.evidence_used,
        confidenceBp: r.confidence_bp,
        webFacts: r.web_facts as Prisma.InputJsonValue,
        evaluatedAt: ts(r.evaluated_ts),
        source: "CHAIN",
      };
      await tx.conditionEvaluation.upsert({
        where: { shipmentId_conditionId: { shipmentId, conditionId: cond.id } },
        create: { shipmentId, conditionId: cond.id, ...data },
        update: data,
      });
      if (r.method === "GENLAYER") {
        await tx.adjudication.updateMany({
          where: { shipmentId, conditionId: cond.id, status: { in: ["REQUESTED", "CONSENSUS_PENDING", "DECIDED"] } },
          data: {
            status: "DECIDED",
            outcome: r.outcome,
            reasonCode: r.reason_code,
            summary: r.summary,
            evidenceUsed: r.evidence_used,
            confidenceBp: r.confidence_bp,
            webFacts: r.web_facts as Prisma.InputJsonValue,
            decidedAt: ts(r.evaluated_ts),
          },
        });
      }
    }
  });
  return chain;
}
