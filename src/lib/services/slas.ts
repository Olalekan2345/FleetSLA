import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, canWrite, type AuthContext } from "@/lib/auth/context";
import { getSlaForUser, partyRoleFor, slaVisibilityWhere } from "@/lib/tenancy";
import { slaInputSchema } from "@/lib/sla/schema";
import { buildTerms, createSlaArgs, termsHash, type SlaTerms } from "@/lib/sla/terms";
import { getGenLayerConfig } from "@/config/genlayer";
import type { Prisma } from "@/generated/prisma/client";

export function newEntityId(prefix: string) {
  return `${prefix}-${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

export async function createSlaDraft(ctx: AuthContext & { activeOrgId: string }, raw: unknown) {
  if (!canWrite(ctx, ctx.activeOrgId)) throw new HttpError(403, "Your role cannot create SLAs");
  const input = slaInputSchema.parse(raw);
  if (input.carrierWallet === ctx.wallet) throw new HttpError(400, "The carrier must be a different wallet from yours");
  const id = newEntityId("sla");
  const terms = buildTerms(input, { slaId: id, shipperWallet: ctx.wallet });
  const hash = termsHash(terms);
  const sla = await db.$transaction(async (tx) => {
    const s = await tx.sla.create({
      data: {
        id,
        name: input.name,
        description: input.description || null,
        shipperOrgId: ctx.activeOrgId,
        shipperWallet: ctx.wallet,
        carrierWallet: input.carrierWallet,
        effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
        effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        cargoRequirements: input.cargoRequirements || null,
        origin: input.origin || null,
        destination: input.destination || null,
        destinationLat: input.destinationLat ?? null,
        destinationLng: input.destinationLng ?? null,
        destinationRadiusM: input.destinationRadiusM ?? null,
        approvedRoute: (input.approvedRoute ?? undefined) as Prisma.InputJsonValue | undefined,
        corridorWidthM: input.corridorWidthM ?? null,
        deliveryWindowStart: input.deliveryWindowStart ? new Date(input.deliveryWindowStart) : null,
        deliveryWindowEnd: input.deliveryWindowEnd ? new Date(input.deliveryWindowEnd) : null,
        evidenceWindowHours: input.evidenceWindowHours,
        disputeWindowHours: input.disputeWindowHours,
        breachSeverities: input.breachSeverities,
        insufficientPolicy: input.insufficientPolicy,
        notes: input.notes || null,
        termsJson: terms as unknown as Prisma.InputJsonValue,
        termsHash: hash,
        createdById: ctx.userId,
      },
    });
    for (const [i, c] of terms.conditions.entries()) {
      const src = input.conditions[i];
      await tx.slaCondition.create({
        data: {
          slaId: id,
          conditionKey: c.conditionKey,
          position: i,
          title: c.title,
          description: c.description || null,
          conditionType: c.conditionType,
          evidenceRequirements: c.evidenceRequirements,
          evaluationMethod: c.conditionType === "DETERMINISTIC" ? "CONTRACT_RULE" : "GENLAYER_ADJUDICATION",
          severity: c.severity,
          consequence: c.consequence,
          consequenceAmount: c.consequenceAmount || null,
          consequenceCurrency: c.consequenceCurrency || null,
          metric: c.metric,
          operator: c.operator,
          thresholdA: c.thresholdA,
          thresholdB: c.thresholdB,
          maxGapMinutes: c.maxGapMinutes,
          clause: c.clause,
          allowedDomains: c.allowedDomains,
          clauseApprovedAt: c.conditionType === "JUDGMENT" && src.clauseApproved ? new Date() : null,
          clauseApprovedById: c.conditionType === "JUDGMENT" && src.clauseApproved ? ctx.userId : null,
        },
      });
    }
    await recordAudit({ type: "SLA_CREATED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "sla", entityId: id, reference: input.name, metadata: { termsHash: hash } }, tx);
    return s;
  });
  return sla;
}

export async function listSlas(ctx: AuthContext) {
  return db.sla.findMany({
    where: slaVisibilityWhere(ctx),
    include: { _count: { select: { conditions: true, shipments: true } } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function orgNames(ids: (string | null)[]) {
  const list = await db.organization.findMany({ where: { id: { in: ids.filter((x): x is string => !!x) } }, select: { id: true, name: true } });
  return new Map(list.map((o) => [o.id, o.name]));
}

/** Arguments the user's wallet will sign for SLA-level contract calls. */
export async function slaChainCall(ctx: AuthContext, slaId: string, method: "create_sla" | "accept_sla" | "cancel_sla") {
  const sla = await getSlaForUser(ctx, slaId);
  const cfg = getGenLayerConfig();
  if (!cfg.contractAddress) throw new HttpError(503, "Contract address not configured");
  const terms = sla.termsJson as unknown as SlaTerms;
  if (method === "create_sla") {
    if (partyRoleFor(ctx, sla) !== "SHIPPER" || !canWrite(ctx, sla.shipperOrgId)) throw new HttpError(403, "Only the shipper can propose this SLA");
    if (sla.status !== "DRAFT") throw new HttpError(409, "SLA has already been proposed");
    if (sla.shipperWallet !== ctx.wallet) throw new HttpError(403, "Propose from the wallet that drafted the SLA");
    if (termsHash(terms) !== sla.termsHash) throw new HttpError(409, "Stored terms do not match their hash");
    return { method, args: createSlaArgs(terms, sla.termsHash!), entityType: "sla" as const, entityId: sla.id };
  }
  if (method === "accept_sla") {
    if (sla.carrierWallet !== ctx.wallet) throw new HttpError(403, "This SLA was proposed to a different carrier wallet");
    if (sla.status !== "PROPOSED") throw new HttpError(409, "SLA is not awaiting acceptance");
    // Recompute the hash from the stored terms: the carrier signs what they are shown.
    if (termsHash(terms) !== sla.termsHash) throw new HttpError(409, "Stored terms do not match their hash");
    return { method, args: [sla.id, sla.termsHash!], entityType: "sla" as const, entityId: sla.id };
  }
  if (partyRoleFor(ctx, sla) !== "SHIPPER") throw new HttpError(403, "Only the shipper can withdraw");
  return { method, args: [sla.id], entityType: "sla" as const, entityId: sla.id };
}
