import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, type AuthContext } from "@/lib/auth/context";
import { assertPartyWriter, getShipmentForUser, getSlaForUser, shipmentVisibilityWhere } from "@/lib/tenancy";
import { hashCanonical } from "@/lib/hashing";
import { newEntityId } from "./slas";
import type { Prisma } from "@/generated/prisma/client";

export const createShipmentSchema = z.object({
  slaId: z.string().min(3),
  reference: z.string().trim().max(80).optional().default(""),
  origin: z.string().trim().max(300).optional().default(""),
  destination: z.string().trim().max(300).optional().default(""),
  scheduledPickup: z.string().optional().nullable(),
  scheduledDelivery: z.string().optional().nullable(),
  vehicleId: z.string().optional().nullable(),
  driverId: z.string().optional().nullable(),
  cargoDescription: z.string().trim().max(1000).optional().default(""),
});

export async function createShipmentDraft(ctx: AuthContext, raw: unknown) {
  const input = createShipmentSchema.parse(raw);
  const sla = await getSlaForUser(ctx, input.slaId);
  assertPartyWriter(ctx, sla);
  if (sla.status !== "ACTIVE") throw new HttpError(409, "Shipments can only be created under an accepted (active) SLA");
  for (const [field, id] of [["vehicleId", input.vehicleId], ["driverId", input.driverId]] as const) {
    if (!id) continue;
    const owner = field === "vehicleId" ? await db.vehicle.findUnique({ where: { id } }) : await db.driver.findUnique({ where: { id } });
    if (!owner || !ctx.orgIds.includes(owner.orgId)) throw new HttpError(404, "Vehicle or driver not found in your organization");
  }
  const id = newEntityId("shp");
  // The manifest hash commits to the operational details without putting them on-chain.
  const manifest = {
    shipmentId: id,
    slaId: sla.id,
    reference: input.reference,
    origin: input.origin || sla.origin,
    destination: input.destination || sla.destination,
    scheduledPickup: input.scheduledPickup ?? null,
    scheduledDelivery: input.scheduledDelivery ?? null,
    cargoDescription: input.cargoDescription,
  };
  const shipment = await db.shipment.create({
    data: {
      id,
      slaId: sla.id,
      reference: input.reference || null,
      origin: manifest.origin || null,
      destination: manifest.destination || null,
      scheduledPickup: input.scheduledPickup ? new Date(input.scheduledPickup) : null,
      scheduledDelivery: input.scheduledDelivery ? new Date(input.scheduledDelivery) : null,
      vehicleId: input.vehicleId || null,
      driverId: input.driverId || null,
      cargoDescription: input.cargoDescription || null,
      manifestJson: manifest as Prisma.InputJsonValue,
      manifestHash: hashCanonical(manifest),
      createdById: ctx.userId,
    },
  });
  await recordAudit({ type: "SHIPMENT_CREATED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "shipment", entityId: id, reference: "draft" });
  return shipment;
}

export async function listShipments(ctx: AuthContext) {
  return db.shipment.findMany({
    where: shipmentVisibilityWhere(ctx),
    include: { sla: { select: { id: true, name: true, carrierOrgId: true, carrierWallet: true } }, vehicle: true },
    orderBy: { updatedAt: "desc" },
  });
}

export type ShipmentMethod = "create_shipment" | "start_trip" | "submit_delivery" | "close_evidence_collection" | "finalize_shipment";

export async function shipmentChainCall(ctx: AuthContext, shipmentId: string, method: ShipmentMethod, extra: { deliveredAt?: string; podEvidenceId?: string } = {}) {
  const s = await getShipmentForUser(ctx, shipmentId);
  const role = assertPartyWriter(ctx, s.sla);
  const walletRole = ctx.wallet === s.sla.shipperWallet ? "SHIPPER" : ctx.wallet === s.sla.carrierWallet ? "CARRIER" : null;
  if (!walletRole) throw new HttpError(403, "Connect the wallet registered for your side of this SLA");
  switch (method) {
    case "create_shipment":
      if (s.status !== "DRAFT") throw new HttpError(409, "Shipment already on-chain");
      return { method, args: [s.id, s.slaId, s.manifestHash!], entityType: "shipment" as const, entityId: s.id };
    case "start_trip":
      if (walletRole !== "CARRIER") throw new HttpError(403, "Only the carrier starts the trip");
      return { method, args: [s.id], entityType: "shipment" as const, entityId: s.id };
    case "submit_delivery": {
      if (walletRole !== "CARRIER") throw new HttpError(403, "Only the carrier submits delivery");
      const at = extra.deliveredAt ? Date.parse(extra.deliveredAt) : Date.now();
      if (!Number.isFinite(at)) throw new HttpError(400, "Invalid delivery time");
      let pod = "";
      if (extra.podEvidenceId) {
        const ev = await db.evidence.findFirst({ where: { id: extra.podEvidenceId, shipmentId: s.id, verificationState: "REGISTERED_ON_CHAIN" } });
        if (!ev) throw new HttpError(400, "Proof of delivery must be registered on-chain first");
        pod = ev.evidenceKey;
      }
      return { method, args: [s.id, Math.floor(at / 1000), pod], entityType: "shipment" as const, entityId: s.id };
    }
    case "close_evidence_collection":
      return { method, args: [s.id], entityType: "shipment" as const, entityId: s.id, role };
    case "finalize_shipment":
      return { method, args: [s.id], entityType: "shipment" as const, entityId: s.id };
  }
}
