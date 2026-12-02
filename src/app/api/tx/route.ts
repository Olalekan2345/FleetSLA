import { z } from "zod";
import { handler, readJson, withIdempotency } from "@/lib/api";
import { HttpError, requireOrg } from "@/lib/auth/context";
import { registerTransaction } from "@/lib/chain/monitor";
import { CONTRACT_METHODS } from "@/config/genlayer";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { db } from "@/lib/db";
import { getShipmentForUser, getSlaForUser } from "@/lib/tenancy";

const body = z.object({
  hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  method: z.enum(CONTRACT_METHODS),
  entityType: z.enum(["sla", "shipment", "evidence", "adjudication", "dispute"]),
  entityId: z.string().min(3).max(80),
  args: z.array(z.unknown()).max(20),
});

/** Register a transaction the user signed in their wallet so the monitor can track it. */
export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  enforceRateLimit(req, "tx-register", 60, 60_000, ctx.userId);
  const input = body.parse(await readJson(req));
  return withIdempotency(req, `${ctx.activeOrgId}:tx`, async () => {
    // The referenced entity must be visible to the caller (tenant isolation).
    if (input.entityType === "sla") await getSlaForUser(ctx, input.entityId);
    else {
      const shipmentId =
        input.entityType === "shipment"
          ? input.entityId
          : input.entityType === "evidence"
            ? (await db.evidence.findUnique({ where: { id: input.entityId } }))?.shipmentId
            : input.entityType === "adjudication"
              ? (await db.adjudication.findUnique({ where: { id: input.entityId } }))?.shipmentId
              : (await db.dispute.findUnique({ where: { id: input.entityId } }))?.shipmentId;
      if (!shipmentId) throw new HttpError(404, "Entity not found");
      await getShipmentForUser(ctx, shipmentId);
    }
    const intent: Record<string, string> = {};
    if (input.method === "accept_sla") {
      // Carrier org linkage is decided here, server-side, from the authenticated session.
      const sla = await getSlaForUser(ctx, input.entityId);
      if (sla.carrierWallet !== ctx.wallet) throw new HttpError(403, "Only the invited carrier wallet can accept");
      if (ctx.orgIds.includes(sla.shipperOrgId) && ctx.memberships.length === 1) {
        throw new HttpError(409, "Accept from your carrier organization, not the shipper organization");
      }
      intent.carrierOrgId = ctx.memberships.find((m) => m.orgId !== sla.shipperOrgId)?.orgId ?? ctx.activeOrgId;
    }
    if (input.entityType === "adjudication") {
      const adj = await db.adjudication.findUnique({ where: { id: input.entityId } });
      if (!adj) throw new HttpError(404, "Adjudication not found");
      await db.adjudication.update({ where: { id: adj.id }, data: { txHash: input.hash, status: "CONSENSUS_PENDING" } });
    }
    const t = await registerTransaction({
      hash: input.hash as `0x${string}`,
      method: input.method,
      entityType: input.entityType,
      entityId: input.entityId,
      args: input.args,
      intent,
      orgId: ctx.activeOrgId,
      userId: ctx.userId,
      wallet: ctx.wallet,
      idempotencyKey: req.headers.get("idempotency-key"),
    });
    return { status: 201, body: { hash: t.hash, status: t.status } };
  });
});
