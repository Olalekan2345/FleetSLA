import { z } from "zod";
import { db } from "@/lib/db";
import { HttpError, type AuthContext } from "@/lib/auth/context";
import { assertPartyWriter, getShipmentForUser } from "@/lib/tenancy";
import { hashCanonical } from "@/lib/hashing";
import type { Prisma } from "@/generated/prisma/client";

export const disputeSchema = z.object({
  statement: z.string().trim().min(20).max(8000),
  references: z.array(z.string().trim().max(300)).max(20).default([]),
});

export async function prepareDispute(ctx: AuthContext, shipmentId: string, raw: unknown) {
  const s = await getShipmentForUser(ctx, shipmentId);
  assertPartyWriter(ctx, s.sla);
  if (s.status !== "FINALIZED") throw new HttpError(409, "Only finalized shipments can be disputed");
  const input = disputeSchema.parse(raw);
  // Only the hash of the statement goes on-chain; the text stays private.
  const statementHash = hashCanonical({ shipmentId, statement: input.statement, references: input.references, by: ctx.wallet });
  const dispute = await db.dispute.create({
    data: {
      shipmentId,
      openedById: ctx.userId,
      openedByWallet: ctx.wallet,
      statement: input.statement,
      statementHash,
      references: input.references as Prisma.InputJsonValue,
    },
  });
  return { method: "open_dispute" as const, args: [shipmentId, statementHash], entityType: "dispute" as const, entityId: dispute.id };
}

export const resolutionSchema = z.object({
  outcome: z.enum(["PASS", "PARTIAL_BREACH", "BREACH", "INSUFFICIENT_EVIDENCE"]),
  terms: z.string().trim().min(10).max(4000),
});

export async function prepareResolution(ctx: AuthContext, disputeId: string, raw: unknown) {
  const d = await db.dispute.findUnique({ where: { id: disputeId } });
  if (!d) throw new HttpError(404, "Dispute not found");
  const s = await getShipmentForUser(ctx, d.shipmentId);
  assertPartyWriter(ctx, s.sla);
  const input = resolutionSchema.parse(raw);
  const resolutionHash = hashCanonical({ disputeId, outcome: input.outcome, terms: input.terms });
  return { method: "propose_resolution" as const, args: [s.id, input.outcome, resolutionHash], entityType: "dispute" as const, entityId: d.id };
}
