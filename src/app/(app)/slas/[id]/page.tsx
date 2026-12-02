import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth, canWrite, HttpError } from "@/lib/auth/context";
import { getSlaForUser, partyRoleFor } from "@/lib/tenancy";
import { db } from "@/lib/db";
import { orgNames } from "@/lib/services/slas";
import { describeRule } from "@/lib/engine/metrics";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import { getGenLayerConfig } from "@/config/genlayer";
import { Tabs } from "@/components/tabs";
import { Badge, ButtonLink, Callout, Card, CardBody, CardHeader, EmptyState, KeyValue, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { GetChainAction, SyncButton } from "@/components/actions";
import { AuditTimeline } from "@/components/audit-timeline";
import { fmtDate, humanize, shortHash } from "@/lib/utils";
import type { EvidenceType } from "@/generated/prisma/client";

export const metadata = { title: "SLA" };

export default async function SlaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const sla = await getSlaForUser(ctx, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const role = partyRoleFor(ctx, sla);
  const isInvitedCarrier = sla.carrierWallet === ctx.wallet && !sla.carrierOrgId;
  const names = await orgNames([sla.shipperOrgId, sla.carrierOrgId]);
  const shipments = role ? await db.shipment.findMany({ where: { slaId: sla.id }, orderBy: { createdAt: "desc" } }) : [];
  const cfg = getGenLayerConfig();
  const writer = role === "SHIPPER" ? canWrite(ctx, sla.shipperOrgId) : role === "CARRIER" && sla.carrierOrgId ? canWrite(ctx, sla.carrierOrgId) : false;
  const txs = await db.chainTransaction.findMany({ where: { entityType: "sla", entityId: sla.id }, orderBy: { createdAt: "asc" } });

  const actions = (
    <>
      {sla.status !== "DRAFT" ? <SyncButton url={`/api/slas/${sla.id}?sync=1`} /> : null}
      {sla.status === "DRAFT" && role === "SHIPPER" && writer ? <GetChainAction url={`/api/slas/${sla.id}/chain?method=create_sla`} label="Propose to carrier" /> : null}
      {sla.status === "PROPOSED" && isInvitedCarrier ? (
        <GetChainAction url={`/api/slas/${sla.id}/chain?method=accept_sla`} label="Accept these terms" confirmText="Accepting records your agreement to these exact terms on GenLayer. Continue?" />
      ) : null}
      {sla.status === "PROPOSED" && role === "SHIPPER" && writer ? <GetChainAction url={`/api/slas/${sla.id}/chain?method=cancel_sla`} label="Withdraw" variant="secondary" confirmText="Withdraw this proposal?" /> : null}
      {sla.status === "ACTIVE" && writer ? <ButtonLink href={`/shipments/new?sla=${sla.id}`}>Create shipment</ButtonLink> : null}
    </>
  );

  const evidenceReqs = new Map<EvidenceType, string[]>();
  for (const c of sla.conditions) for (const t of c.evidenceRequirements as EvidenceType[]) evidenceReqs.set(t, [...(evidenceReqs.get(t) ?? []), c.title]);

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/slas">SLAs</Link>}
        title={
          <span className="flex items-center gap-3">
            {sla.name} <StatusBadge status={sla.status} />
          </span>
        }
        description={sla.description ?? undefined}
        actions={actions}
      />
      {isInvitedCarrier && sla.status === "PROPOSED" ? (
        <div className="mb-6">
          <Callout tone="warn" title="You have been invited as the carrier">
            Review every condition below. Accepting signs the terms hash <Mono>{shortHash(sla.termsHash, 10, 8)}</Mono> from your wallet; the shipper cannot change these terms afterwards.
          </Callout>
        </div>
      ) : null}
      {sla.status === "DRAFT" ? (
        <div className="mb-6">
          <Callout tone="info" title="Draft">
            This SLA exists only in FleetSLA. Proposing records the terms hash, parties and conditions on {cfg.network.label} and invites the carrier to accept.
          </Callout>
        </div>
      ) : null}

      <Tabs
        tabs={[
          {
            id: "overview",
            label: "Overview",
            content: (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="Agreement" />
                  <CardBody>
                    <KeyValue
                      items={[
                        ["Shipper", <span key="s">{names.get(sla.shipperOrgId)} <Mono>{shortHash(sla.shipperWallet)}</Mono></span>],
                        ["Carrier", <span key="c">{sla.carrierOrgId ? names.get(sla.carrierOrgId) : "Not yet accepted"} <Mono>{shortHash(sla.carrierWallet)}</Mono></span>],
                        ["Service period", sla.effectiveFrom || sla.effectiveTo ? `${fmtDate(sla.effectiveFrom, false)} – ${fmtDate(sla.effectiveTo, false)}` : "Open-ended"],
                        ["Delivery window", sla.deliveryWindowStart ? `${fmtDate(sla.deliveryWindowStart)} – ${fmtDate(sla.deliveryWindowEnd)}` : "—"],
                        ["Origin", sla.origin],
                        ["Destination", sla.destination ? `${sla.destination}${sla.destinationLat != null ? ` (${sla.destinationLat}, ${sla.destinationLng}; r=${sla.destinationRadiusM ?? "—"} m)` : ""}` : null],
                        ["Cargo requirements", sla.cargoRequirements],
                        ["Notes", sla.notes],
                      ]}
                    />
                  </CardBody>
                </Card>
                <Card>
                  <CardHeader title="Decision policy" />
                  <CardBody>
                    <KeyValue
                      className="sm:grid-cols-1"
                      items={[
                        ["Full breach when breached", sla.breachSeverities.join(", ").toLowerCase()],
                        ["Insufficient evidence", sla.insufficientPolicy === "TREAT_AS_BREACH" ? "Treated as breach" : "Reported as insufficient evidence"],
                        ["Evidence window", `${sla.evidenceWindowHours} h after delivery`],
                        ["Dispute period", `${sla.disputeWindowHours} h after finalization`],
                      ]}
                    />
                  </CardBody>
                </Card>
              </div>
            ),
          },
          {
            id: "conditions",
            label: `Conditions (${sla.conditions.length})`,
            content: (
              <Card>
                <Table>
                  <thead>
                    <tr>
                      <Th>Condition</Th>
                      <Th>Type</Th>
                      <Th>Evaluation</Th>
                      <Th>Severity</Th>
                      <Th>Consequence</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {sla.conditions.map((c) => (
                      <tr key={c.id}>
                        <Td className="max-w-md">
                          <div className="font-medium text-slate-900">{c.title}</div>
                          <Mono className="text-slate-400">{c.conditionKey}</Mono>
                          {c.clause ? <p className="mt-1 text-sm italic text-slate-600">&ldquo;{c.clause}&rdquo;</p> : null}
                          {c.allowedDomains.length ? <p className="mt-1 text-xs text-slate-500">Allowed sources: {c.allowedDomains.join(", ")}</p> : null}
                        </Td>
                        <Td>
                          <Badge tone={c.conditionType === "JUDGMENT" ? "info" : "navy"}>{humanize(c.conditionType)}</Badge>
                        </Td>
                        <Td className="text-sm">
                          {c.conditionType === "DETERMINISTIC" ? describeRule(c) : "GenLayer adjudication"}
                          {c.maxGapMinutes ? <div className="text-xs text-slate-500">Max gap {c.maxGapMinutes} min</div> : null}
                        </Td>
                        <Td>{humanize(c.severity)}</Td>
                        <Td>
                          {humanize(c.consequence)}
                          {c.consequenceAmount ? (
                            <div className="tabular text-xs text-slate-500">
                              {c.consequenceAmount} {c.consequenceCurrency}
                            </div>
                          ) : null}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </Card>
            ),
          },
          {
            id: "shipments",
            label: `Shipments (${shipments.length})`,
            content: (
              <Card>
                {shipments.length === 0 ? (
                  <EmptyState
                    title="No shipments under this SLA."
                    description={sla.status === "ACTIVE" ? "Create a shipment to start collecting evidence against these terms." : "Shipments can be created once the carrier accepts the terms."}
                    action={sla.status === "ACTIVE" && writer ? <ButtonLink href={`/shipments/new?sla=${sla.id}`}>Create shipment</ButtonLink> : undefined}
                  />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Shipment</Th>
                        <Th>Status</Th>
                        <Th>Scheduled delivery</Th>
                        <Th>SLA result</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {shipments.map((s) => (
                        <tr key={s.id}>
                          <Td>
                            <Link className="font-medium text-navy-700 hover:underline" href={`/shipments/${s.id}`}>
                              {s.reference || s.id}
                            </Link>
                          </Td>
                          <Td>
                            <StatusBadge status={s.status} />
                          </Td>
                          <Td>{fmtDate(s.scheduledDelivery)}</Td>
                          <Td>{s.finalOutcome ? <StatusBadge status={s.finalOutcome} /> : "—"}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            ),
          },
          {
            id: "evidence",
            label: "Evidence requirements",
            content: (
              <Card>
                {evidenceReqs.size === 0 ? (
                  <p className="px-5 py-6 text-sm text-slate-500">No evidence types were specified for these conditions.</p>
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Evidence type</Th>
                        <Th>Required by</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...evidenceReqs.entries()].map(([t, conds]) => (
                        <tr key={t}>
                          <Td className="font-medium">{EVIDENCE_TYPE_LABELS[t]}</Td>
                          <Td>{conds.join(", ")}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            ),
          },
          {
            id: "activity",
            label: "Activity",
            content: (
              <Card>
                <CardBody>
                  <AuditTimeline entities={[{ type: "sla", id: sla.id }]} />
                </CardBody>
              </Card>
            ),
          },
          {
            id: "contract",
            label: "Contract",
            content: (
              <Card>
                <CardHeader title="On-chain record" description="Technical details for independent verification" />
                <CardBody>
                  <KeyValue
                    items={[
                      ["GenLayer network", sla.chainNetwork ?? cfg.network.label],
                      ["Contract address", <Mono key="a">{sla.chainContract ?? cfg.contractAddress ?? "not configured"}</Mono>],
                      ["On-chain SLA id", <Mono key="i">{sla.id}</Mono>],
                      ["SLA terms hash (sha256)", <Mono key="h">{sla.termsHash}</Mono>],
                      ["On-chain status", sla.chainStatus ?? "not proposed"],
                      ["Last synchronised", fmtDate(sla.chainSyncedAt)],
                      ["Creation transaction", <Mono key="c">{sla.chainCreateTx ?? "—"}</Mono>],
                      ["Acceptance transaction", <Mono key="t">{sla.chainAcceptTx ?? "—"}</Mono>],
                      ["Shipper wallet", <Mono key="sw">{sla.shipperWallet}</Mono>],
                      ["Carrier wallet", <Mono key="cw">{sla.carrierWallet}</Mono>],
                    ]}
                  />
                  {txs.length ? (
                    <div className="mt-6">
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Transactions</h4>
                      <Table>
                        <thead>
                          <tr>
                            <Th>Method</Th>
                            <Th>Hash</Th>
                            <Th>Consensus</Th>
                            <Th>Execution</Th>
                          </tr>
                        </thead>
                        <tbody>
                          {txs.map((t) => (
                            <tr key={t.hash}>
                              <Td>
                                <Mono>{t.method}</Mono>
                              </Td>
                              <Td>
                                <Mono>{shortHash(t.hash, 10, 8)}</Mono>
                              </Td>
                              <Td>{t.statusName ?? t.status}</Td>
                              <Td>
                                <StatusBadge status={t.executionResult === "SUCCEEDED" ? "PASS" : t.executionResult === "FAILED" ? "FAILED" : "PENDING"} />
                              </Td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </div>
                  ) : null}
                </CardBody>
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}
