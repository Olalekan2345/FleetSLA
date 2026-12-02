/**
 * Tenant isolation against a real PostgreSQL test database.
 * All rows created here are TEST FIXTURES in the isolated fleetsla_test DB.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { HttpError, type AuthContext } from "@/lib/auth/context";
import { getShipmentForUser, getSlaForUser, slaVisibilityWhere, assertPartyWriter } from "@/lib/tenancy";
import { createSlaDraft, listSlas } from "@/lib/services/slas";
import { createShipmentDraft } from "@/lib/services/shipments";
import { getOverviewMetrics } from "@/lib/services/overview";

const W = (n: number) => `0x${String(n).repeat(40)}`.slice(0, 42);

async function makeUser(wallet: string, orgName: string, kind: "SHIPPER" | "CARRIER", role: "ADMIN" | "REVIEWER" = "ADMIN") {
  const user = await db.user.create({ data: { walletAddress: wallet } });
  const org = await db.organization.create({ data: { name: orgName, kind, onboardingDoneAt: new Date() } });
  await db.membership.create({ data: { userId: user.id, orgId: org.id, role } });
  const ctx: AuthContext & { activeOrgId: string } = {
    userId: user.id,
    wallet,
    displayName: null,
    memberships: [{ orgId: org.id, orgName, role, kind }],
    orgIds: [org.id],
    activeOrgId: org.id,
  };
  return ctx;
}

const slaBody = (carrier: string) => ({
  name: "Isolation lane",
  carrierWallet: carrier,
  evidenceWindowHours: 1,
  disputeWindowHours: 1,
  breachSeverities: ["CRITICAL"],
  insufficientPolicy: "INSUFFICIENT_EVIDENCE",
  conditions: [{ title: "On time", conditionType: "DETERMINISTIC", severity: "MAJOR", consequence: "FLAG_FOR_REVIEW", metric: "delivery_unix_ts", operator: "before_timestamp", thresholdA: "2026-12-31T00:00:00Z" }],
});

let shipperA: AuthContext & { activeOrgId: string };
let carrierB: AuthContext & { activeOrgId: string };
let outsiderC: AuthContext & { activeOrgId: string };
let reviewerA: AuthContext & { activeOrgId: string };
let slaId: string;

beforeAll(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "AuditEvent","Settlement","Dispute","Adjudication","ConditionEvaluation","TelemetryReading","Evidence","Shipment","SlaCondition","Sla","Membership","Organization","User","ChainTransaction","IdempotencyRecord" CASCADE',
  );
  shipperA = await makeUser(W(1), "Shipper A", "SHIPPER");
  carrierB = await makeUser(W(2), "Carrier B", "CARRIER");
  outsiderC = await makeUser(W(3), "Outsider C", "SHIPPER");
  reviewerA = { ...(await makeUser(W(4), "tmp", "SHIPPER", "REVIEWER")) };
  // put the reviewer into shipper A's org as read-only
  await db.membership.create({ data: { userId: reviewerA.userId, orgId: shipperA.activeOrgId, role: "REVIEWER" } });
  reviewerA = { ...reviewerA, memberships: [{ orgId: shipperA.activeOrgId, orgName: "Shipper A", role: "REVIEWER", kind: "SHIPPER" }], orgIds: [shipperA.activeOrgId], activeOrgId: shipperA.activeOrgId };
  slaId = (await createSlaDraft(shipperA, slaBody(W(2)))).id;
});

afterAll(async () => {
  await db.$disconnect();
});

describe("tenant isolation", () => {
  it("an unrelated organization cannot see or open another org's SLA", async () => {
    expect(await listSlas(outsiderC)).toHaveLength(0);
    await expect(getSlaForUser(outsiderC, slaId)).rejects.toBeInstanceOf(HttpError);
    expect(await db.sla.count({ where: { AND: [{ id: slaId }, slaVisibilityWhere(outsiderC)] } })).toBe(0);
  });

  it("the invited carrier sees a draft only once it is proposed to their wallet", async () => {
    await expect(getSlaForUser(carrierB, slaId)).rejects.toBeInstanceOf(HttpError); // DRAFT
    await db.sla.update({ where: { id: slaId }, data: { status: "PROPOSED" } });
    expect((await getSlaForUser(carrierB, slaId)).id).toBe(slaId);
    await expect(getSlaForUser(outsiderC, slaId)).rejects.toBeInstanceOf(HttpError);
  });

  it("after acceptance both party orgs see the SLA and its shipments; outsiders do not", async () => {
    await db.sla.update({ where: { id: slaId }, data: { status: "ACTIVE", carrierOrgId: carrierB.activeOrgId } });
    const shp = await createShipmentDraft(carrierB, { slaId });
    expect((await getShipmentForUser(shipperA, shp.id)).id).toBe(shp.id);
    expect((await getShipmentForUser(carrierB, shp.id)).id).toBe(shp.id);
    await expect(getShipmentForUser(outsiderC, shp.id)).rejects.toMatchObject({ status: 404 });
    const outsiderMetrics = await getOverviewMetrics(outsiderC);
    expect(outsiderMetrics.shipmentCount).toBe(0);
    expect(outsiderMetrics.slaCount).toBe(0);
  });

  it("read-only reviewers cannot act for their organization", async () => {
    const sla = await getSlaForUser(reviewerA, slaId);
    expect(() => assertPartyWriter(reviewerA, sla)).toThrow(/read-only/);
    await expect(createShipmentDraft(reviewerA, { slaId })).rejects.toMatchObject({ status: 403 });
  });

  it("outsiders cannot create shipments under another org's SLA", async () => {
    await expect(createShipmentDraft(outsiderC, { slaId })).rejects.toMatchObject({ status: 404 });
  });

  it("audit events are append-only at the database level", async () => {
    const e = await db.auditEvent.findFirstOrThrow({ where: { entityId: slaId } });
    await expect(db.auditEvent.update({ where: { id: e.id }, data: { reference: "rewritten" } })).rejects.toThrow();
    await expect(db.auditEvent.delete({ where: { id: e.id } })).rejects.toThrow();
  });

  it("an empty organization's overview has no invented numbers", async () => {
    const fresh = await makeUser(W(5), "Fresh Org", "SHIPPER");
    const m = await getOverviewMetrics(fresh);
    expect(m).toMatchObject({ slaCount: 0, shipmentCount: 0, activeShipments: 0, openAdjudications: 0, complianceRate: null, breachesRequiringAction: 0, evidenceAwaitingReview: 0 });
  });
});
