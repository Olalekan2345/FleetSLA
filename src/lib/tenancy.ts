/**
 * Tenant isolation. Every query for SLA-scoped data goes through these filters.
 *
 * A user may see an SLA when one of their organizations is the shipper or the
 * carrier, or when the SLA was proposed to their wallet and is awaiting their
 * acceptance (an invitation). Nothing else.
 */
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { HttpError, canWrite, type AuthContext } from "@/lib/auth/context";

export function slaVisibilityWhere(ctx: Pick<AuthContext, "orgIds" | "wallet">): Prisma.SlaWhereInput {
  return {
    OR: [
      { shipperOrgId: { in: ctx.orgIds } },
      { carrierOrgId: { in: ctx.orgIds } },
      { carrierWallet: ctx.wallet, status: "PROPOSED", carrierOrgId: null },
    ],
  };
}

export function shipmentVisibilityWhere(ctx: Pick<AuthContext, "orgIds" | "wallet">): Prisma.ShipmentWhereInput {
  return {
    sla: {
      OR: [{ shipperOrgId: { in: ctx.orgIds } }, { carrierOrgId: { in: ctx.orgIds } }],
    },
  };
}

export type PartyRole = "SHIPPER" | "CARRIER";

export async function getSlaForUser(ctx: AuthContext, slaId: string) {
  const sla = await db.sla.findFirst({
    where: { AND: [{ id: slaId }, slaVisibilityWhere(ctx)] },
    include: { conditions: { orderBy: { position: "asc" } } },
  });
  if (!sla) throw new HttpError(404, "SLA not found");
  return sla;
}

/** Which side of the SLA the user's organizations represent. */
export function partyRoleFor(
  ctx: Pick<AuthContext, "orgIds">,
  sla: { shipperOrgId: string; carrierOrgId: string | null },
): PartyRole | null {
  if (ctx.orgIds.includes(sla.shipperOrgId)) return "SHIPPER";
  if (sla.carrierOrgId && ctx.orgIds.includes(sla.carrierOrgId)) return "CARRIER";
  return null;
}

export async function getShipmentForUser(ctx: AuthContext, shipmentId: string) {
  const shipment = await db.shipment.findFirst({
    where: { AND: [{ id: shipmentId }, shipmentVisibilityWhere(ctx)] },
    include: { sla: { include: { conditions: { orderBy: { position: "asc" } } } }, vehicle: true, driver: true },
  });
  if (!shipment) throw new HttpError(404, "Shipment not found");
  return shipment;
}

/** Throws unless the user can write on behalf of a party organization of this SLA. */
export function assertPartyWriter(ctx: AuthContext, sla: { shipperOrgId: string; carrierOrgId: string | null }): PartyRole {
  const role = partyRoleFor(ctx, sla);
  if (!role) throw new HttpError(403, "Your organization is not a party to this SLA");
  const orgId = role === "SHIPPER" ? sla.shipperOrgId : sla.carrierOrgId!;
  if (!canWrite(ctx, orgId)) throw new HttpError(403, "Your role is read-only for this organization");
  return role;
}
