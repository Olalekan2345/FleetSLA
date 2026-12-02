import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { getPaymentAdapter, settlementStatusAfter } from "./adapter";

const MONETARY = ["SERVICE_CREDIT", "PENALTY", "PAYMENT_RELEASE", "PAYMENT_HOLD", "PARTIAL_RELEASE"];

/**
 * Called once when a shipment is finalized on-chain. Creates one settlement
 * record per triggered monetary consequence. Amounts come from the agreed SLA
 * terms (never computed from invented rates).
 */
export async function createSettlementsForShipment(shipmentId: string) {
  const shipment = await db.shipment.findUnique({ where: { id: shipmentId }, include: { sla: { include: { conditions: true } }, settlements: true } });
  if (!shipment || shipment.settlements.length > 0) return;
  const triggered = (shipment.consequences as { condition_id: string; consequence: string }[] | null) ?? [];
  const adapter = getPaymentAdapter();
  for (const t of triggered) {
    if (!MONETARY.includes(t.consequence)) continue;
    const cond = shipment.sla.conditions.find((c) => c.conditionKey === t.condition_id);
    await db.settlement.create({
      data: {
        shipmentId,
        conditionId: cond?.id ?? null,
        consequence: t.consequence,
        adapter: adapter.id,
        status: adapter.isConfigured() ? "PENDING" : "NOT_CONFIGURED",
        amount: cond?.consequenceAmount || null,
        asset: cond?.consequenceCurrency || null,
      },
    });
  }
}

export async function executeSettlement(settlementId: string, actor: { userId: string; wallet: string; orgId: string }) {
  const s = await db.settlement.findUnique({ where: { id: settlementId } });
  if (!s) throw new Error("Settlement not found");
  if (s.status === "SETTLED") return s;
  const adapter = getPaymentAdapter();
  if (!adapter.isConfigured()) return s;
  let result;
  try {
    const exec = await adapter.execute({ settlementId, consequence: s.consequence, amount: s.amount, asset: s.asset });
    result = { exec, ...settlementStatusAfter(exec) };
  } catch (err) {
    result = { exec: null, ...settlementStatusAfter(null, err) };
  }
  const updated = await db.settlement.update({
    where: { id: settlementId },
    data: {
      status: result.status,
      error: result.error,
      txHash: result.exec?.txHash ?? null,
      network: result.exec?.network ?? null,
      settledAt: result.status === "SETTLED" ? new Date() : null,
    },
  });
  if (result.status === "SETTLED") {
    await recordAudit({ type: "SETTLEMENT_COMPLETED", orgId: actor.orgId, actorUserId: actor.userId, actorWallet: actor.wallet, entityType: "settlement", entityId: settlementId, txHash: updated.txHash });
  }
  return updated;
}
