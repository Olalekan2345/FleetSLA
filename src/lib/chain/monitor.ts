/**
 * Transaction monitor.
 *
 *  - registerTransaction(): records a user-signed tx hash after verifying on the
 *    network that it really targets our contract, calls the claimed method and
 *    was sent from the user's wallet (prevents spoofed registrations).
 *  - checkTransaction(): polls status, classifies consensus vs execution result,
 *    and applies business effects exactly once (idempotent via effectsAppliedAt)
 *    and only after execution succeeded.
 *  - Retry/backoff is driven by `attempts`; scripts/chain-sync.ts runs it in a loop.
 */
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError } from "@/lib/auth/context";
import { getGenLayerConfig, CONTRACT_METHODS, type ContractMethod } from "@/config/genlayer";
import { getReadClient, requireContractAddress } from "./client";
import { classifyTransaction, mayApplyEffects } from "./status";
import { syncShipment, syncSla } from "./sync";
import { createSettlementsForShipment } from "@/lib/payments/settlement";
import type { AuditEventType, ChainTransaction, Prisma } from "@/generated/prisma/client";

const MAX_NOT_FOUND_ATTEMPTS = 20;

/** genlayer-js brands hashes with a fixed length; we validate the format ourselves. */
type TxHash = Parameters<ReturnType<typeof getReadClient>["getTransaction"]>[0]["hash"];

export interface RegisterInput {
  hash: `0x${string}`;
  method: ContractMethod;
  entityType: "sla" | "shipment" | "evidence" | "adjudication" | "dispute";
  entityId: string;
  args: unknown[];
  /** Server-determined side effects to apply on success (e.g. which org accepted) */
  intent?: Record<string, string>;
  orgId: string;
  userId: string;
  wallet: string;
  idempotencyKey?: string | null;
}

function decodedMethodName(tx: unknown): string | null {
  const d = (tx as { txDataDecoded?: { functionName?: string; callData?: { method?: string } } })?.txDataDecoded;
  return d?.functionName ?? d?.callData?.method ?? null;
}

export async function registerTransaction(input: RegisterInput): Promise<ChainTransaction> {
  if (!CONTRACT_METHODS.includes(input.method)) throw new HttpError(400, "Unknown contract method");
  if (!/^0x[0-9a-fA-F]{64}$/.test(input.hash)) throw new HttpError(400, "Invalid transaction hash");
  const existing = await db.chainTransaction.findUnique({ where: { hash: input.hash } });
  if (existing) return existing; // idempotent
  const cfg = getGenLayerConfig();
  const contract = requireContractAddress();

  // Verify the transaction on the network before trusting the claim.
  let tx: Awaited<ReturnType<ReturnType<typeof getReadClient>["getTransaction"]>> | null = null;
  for (let i = 0; i < 5 && !tx; i++) {
    tx = await getReadClient()
      .getTransaction({ hash: input.hash as TxHash })
      .catch(() => null);
    if (!tx) await new Promise((r) => setTimeout(r, 1500));
  }
  if (tx) {
    const sender = String(tx.sender ?? tx.from_address ?? "").toLowerCase();
    const recipient = String(tx.recipient ?? tx.to_address ?? "").toLowerCase();
    if (sender && sender !== input.wallet.toLowerCase()) throw new HttpError(403, "Transaction was not sent from your wallet");
    if (recipient && recipient !== contract.toLowerCase()) throw new HttpError(400, "Transaction does not target the FleetSLA contract");
    const method = decodedMethodName(tx);
    if (method && method !== input.method) throw new HttpError(400, "Transaction method does not match");
  }

  return db.chainTransaction.create({
    data: {
      hash: input.hash,
      network: cfg.network.id,
      contractAddress: contract,
      method: input.method,
      args: { args: input.args, intent: input.intent ?? {} } as Prisma.InputJsonValue,
      entityType: input.entityType,
      entityId: input.entityId,
      orgId: input.orgId,
      submittedById: input.userId,
      submittedWallet: input.wallet.toLowerCase(),
      idempotencyKey: input.idempotencyKey ?? null,
      status: tx ? "PROCESSING" : "SUBMITTED",
    },
  });
}

const AUDIT_FOR_METHOD: Partial<Record<ContractMethod, AuditEventType>> = {
  create_sla: "SLA_PROPOSED",
  accept_sla: "SLA_ACCEPTED",
  cancel_sla: "SLA_CANCELLED",
  create_shipment: "SHIPMENT_CREATED",
  start_trip: "TRIP_STARTED",
  register_evidence: "EVIDENCE_REGISTERED",
  submit_delivery: "DELIVERY_SUBMITTED",
  close_evidence_collection: "EVIDENCE_LOCKED",
  record_measurement: "MEASUREMENT_RECORDED",
  request_adjudication: "ADJUDICATION_FINALIZED",
  finalize_shipment: "SHIPMENT_FINALIZED",
  open_dispute: "DISPUTE_OPENED",
  propose_resolution: "DISPUTE_RESOLUTION_PROPOSED",
};

async function shipmentIdFor(t: ChainTransaction): Promise<string | null> {
  if (t.entityType === "shipment") return t.entityId;
  if (t.entityType === "evidence") return (await db.evidence.findUnique({ where: { id: t.entityId } }))?.shipmentId ?? null;
  if (t.entityType === "adjudication") return (await db.adjudication.findUnique({ where: { id: t.entityId } }))?.shipmentId ?? null;
  if (t.entityType === "dispute") return (await db.dispute.findUnique({ where: { id: t.entityId } }))?.shipmentId ?? null;
  return null;
}

async function applyEffects(t: ChainTransaction) {
  const method = t.method as ContractMethod;
  if (t.entityType === "sla") {
    await syncSla(t.entityId);
    if (method === "create_sla") await db.sla.update({ where: { id: t.entityId }, data: { chainCreateTx: t.hash } });
    if (method === "accept_sla") {
      // intent is determined server-side at registration (never from the client)
      const intent = (t.args as { intent?: { carrierOrgId?: string } } | null)?.intent;
      await db.sla.update({ where: { id: t.entityId }, data: { chainAcceptTx: t.hash, carrierOrgId: intent?.carrierOrgId ?? undefined } });
    }
  } else {
    const shipmentId = await shipmentIdFor(t);
    if (shipmentId) {
      await syncShipment(shipmentId);
      if (method === "register_evidence") await db.evidence.update({ where: { id: t.entityId }, data: { chainTxHash: t.hash } });
      if (method === "request_adjudication") {
        await db.adjudication.update({ where: { id: t.entityId }, data: { consensusStatus: t.statusName, executionResult: "SUCCEEDED" } });
      }
      if (method === "record_measurement") {
        await db.conditionEvaluation.updateMany({ where: { shipmentId, chainTxHash: null, method: "DETERMINISTIC" }, data: { chainTxHash: t.hash } });
      }
      if (method === "open_dispute") await db.dispute.update({ where: { id: t.entityId }, data: { status: "OPEN_ON_CHAIN", txHash: t.hash } });
      if (method === "finalize_shipment") await createSettlementsForShipment(shipmentId);
    }
  }
  const type = AUDIT_FOR_METHOD[method];
  if (type) {
    await recordAudit({
      type,
      orgId: t.orgId,
      actorUserId: t.submittedById,
      actorWallet: t.submittedWallet,
      entityType: t.entityType,
      entityId: t.entityId,
      reference: method,
      txHash: t.hash,
    });
  }
}

export async function checkTransaction(hash: string): Promise<ChainTransaction> {
  const t = await db.chainTransaction.findUnique({ where: { hash } });
  if (!t) throw new HttpError(404, "Unknown transaction");
  if (t.effectsAppliedAt || t.executionResult === "FAILED") return t;

  const tx = await getReadClient()
    .getTransaction({ hash: hash as TxHash })
    .catch((e: unknown) => {
      return { __error: String((e as Error)?.message ?? e) } as const;
    });

  if ("__error" in tx) {
    const attempts = t.attempts + 1;
    return db.chainTransaction.update({
      where: { hash },
      data: {
        attempts,
        lastCheckedAt: new Date(),
        lastError: tx.__error.slice(0, 500),
        status: attempts >= MAX_NOT_FOUND_ATTEMPTS && t.status === "SUBMITTED" ? "NOT_FOUND" : t.status,
      },
    });
  }

  // Re-verify identity on every check (covers registrations made before the tx was visible).
  const sender = String(tx.sender ?? tx.from_address ?? "").toLowerCase();
  const recipient = String(tx.recipient ?? tx.to_address ?? "").toLowerCase();
  const method = decodedMethodName(tx);
  if ((sender && sender !== t.submittedWallet) || (recipient && recipient !== t.contractAddress.toLowerCase()) || (method && method !== t.method)) {
    return db.chainTransaction.update({
      where: { hash },
      data: { executionResult: "FAILED", lastCheckedAt: new Date(), lastError: "Transaction does not match its registration (sender, contract or method)" },
    });
  }

  const { status, execution } = classifyTransaction(tx);
  let updated = await db.chainTransaction.update({
    where: { hash },
    data: {
      status,
      statusName: tx.statusName ?? null,
      executionResult: execution,
      executionDetail: tx.txExecutionResultName ?? null,
      attempts: t.attempts + 1,
      lastCheckedAt: new Date(),
      lastError: null,
    },
  });

  if (execution === "FAILED") {
    if (t.entityType === "adjudication") {
      await db.adjudication.update({
        where: { id: t.entityId },
        data: { status: status === "UNDETERMINED" ? "UNDETERMINED" : "FAILED", consensusStatus: tx.statusName ?? status, executionResult: "FAILED" },
      });
    }
    await recordAudit({
      type: "TRANSACTION_FAILED",
      orgId: t.orgId,
      actorUserId: t.submittedById,
      actorWallet: t.submittedWallet,
      entityType: t.entityType,
      entityId: t.entityId,
      reference: `${t.method}: ${tx.txExecutionResultName ?? status}`,
      txHash: hash,
    });
  }

  if (mayApplyEffects(status, execution) && !updated.effectsAppliedAt) {
    // Claim the effect slot atomically so concurrent checkers apply effects once.
    const claimed = await db.chainTransaction.updateMany({ where: { hash, effectsAppliedAt: null }, data: { effectsAppliedAt: new Date() } });
    if (claimed.count === 1) {
      try {
        await applyEffects(updated);
      } catch (err) {
        await db.chainTransaction.update({ where: { hash }, data: { effectsAppliedAt: null, lastError: `effects: ${String(err)}`.slice(0, 500) } });
        throw err;
      }
    }
    updated = (await db.chainTransaction.findUnique({ where: { hash } }))!;
  } else if (t.entityType === "adjudication" && status === "CONSENSUS_PENDING") {
    await db.adjudication.update({ where: { id: t.entityId }, data: { status: "CONSENSUS_PENDING", consensusStatus: tx.statusName ?? null } });
  }
  return updated;
}

/** Process all pending transactions once (used by the background worker). */
export async function processPending(limit = 25): Promise<number> {
  const pending = await db.chainTransaction.findMany({
    where: {
      OR: [
        { status: { in: ["SUBMITTED", "PROCESSING", "CONSENSUS_PENDING"] } },
        { status: { in: ["ACCEPTED", "FINALIZED"] }, executionResult: "SUCCEEDED", effectsAppliedAt: null },
      ],
    },
    orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } },
    take: limit,
  });
  for (const t of pending) {
    // exponential backoff: skip if checked recently relative to attempts
    const backoffMs = Math.min(60_000, 2_000 * 2 ** Math.min(t.attempts, 5));
    if (t.lastCheckedAt && Date.now() - t.lastCheckedAt.getTime() < backoffMs) continue;
    await checkTransaction(t.hash).catch((e) => console.error(`[monitor] ${t.hash}`, e));
  }
  return pending.length;
}
