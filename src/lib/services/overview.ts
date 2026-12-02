/**
 * Overview metrics. Every number is a COUNT or RATIO over the user's own
 * records. When the denominator is zero the metric is null and the UI says so.
 */
import { db } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/context";
import { shipmentVisibilityWhere, slaVisibilityWhere } from "@/lib/tenancy";

export interface OverviewMetrics {
  slaCount: number;
  shipmentCount: number;
  activeShipments: number;
  openAdjudications: number;
  finalizedShipments: number;
  passedShipments: number;
  complianceRate: number | null; // null when no finalized shipments
  breachesRequiringAction: number;
  evidenceAwaitingReview: number;
  pendingInvitations: number;
}

export async function getOverviewMetrics(ctx: AuthContext): Promise<OverviewMetrics> {
  const shipWhere = shipmentVisibilityWhere(ctx);
  const [slaCount, shipmentCount, activeShipments, openAdjudications, finalized, passed, breaches, evidenceAwaiting, invitations] = await Promise.all([
    db.sla.count({ where: slaVisibilityWhere(ctx) }),
    db.shipment.count({ where: shipWhere }),
    db.shipment.count({ where: { AND: [shipWhere, { status: { in: ["CREATED", "IN_TRANSIT", "DELIVERED", "EVIDENCE_LOCKED"] } }] } }),
    db.adjudication.count({ where: { shipment: shipWhere, status: { in: ["REQUESTED", "CONSENSUS_PENDING"] } } }),
    db.shipment.count({ where: { AND: [shipWhere, { finalOutcome: { not: null } }] } }),
    db.shipment.count({ where: { AND: [shipWhere, { finalOutcome: "PASS" }] } }),
    db.shipment.count({ where: { AND: [shipWhere, { finalOutcome: { in: ["BREACH", "PARTIAL_BREACH"] } }, { status: { in: ["FINALIZED", "DISPUTED"] } }] } }),
    db.evidence.count({ where: { shipment: shipWhere, verificationState: { in: ["RECEIVED", "HASH_VERIFIED"] } } }),
    db.sla.count({ where: { carrierWallet: ctx.wallet, status: "PROPOSED", carrierOrgId: null } }),
  ]);
  return {
    slaCount,
    shipmentCount,
    activeShipments,
    openAdjudications,
    finalizedShipments: finalized,
    passedShipments: passed,
    complianceRate: finalized > 0 ? passed / finalized : null,
    breachesRequiringAction: breaches,
    evidenceAwaitingReview: evidenceAwaiting,
    pendingInvitations: invitations,
  };
}
