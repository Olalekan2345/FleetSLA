import Link from "next/link";
import { notFound } from "next/navigation";
import { HttpError, requireAuth } from "@/lib/auth/context";
import { getShipmentForUser, partyRoleFor } from "@/lib/tenancy";
import { db } from "@/lib/db";
import { orgNames } from "@/lib/services/slas";
import { planMeasurements } from "@/lib/services/evaluation";
import { METRICS, describeRule, fromBaseUnits } from "@/lib/engine/metrics";
import { deviationSegments, type LatLng } from "@/lib/engine/geo";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import { Tabs } from "@/components/tabs";
import { Badge, ButtonLink, Callout, Card, CardBody, CardHeader, KeyValue, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { GetChainAction, PostChainAction, SyncButton } from "@/components/actions";
import { AuditTimeline } from "@/components/audit-timeline";
import { JourneyMap, TemperatureChart } from "@/components/charts";
import { DeliveryForm, DisputeForm, EvidenceUploader, ResolutionForm } from "./widgets";
import { fmtDate, humanize, shortHash } from "@/lib/utils";

export const metadata = { title: "Shipment" };

export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const s = await getShipmentForUser(ctx, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const sla = s.sla;
  const role = partyRoleFor(ctx, sla);
  const walletRole = ctx.wallet === sla.shipperWallet ? "SHIPPER" : ctx.wallet === sla.carrierWallet ? "CARRIER" : null;
  const [evidence, readings, evaluations, adjudications, disputes, settlements, names] = await Promise.all([
    db.evidence.findMany({ where: { shipmentId: id }, orderBy: { receivedAt: "asc" } }),
    db.telemetryReading.findMany({ where: { shipmentId: id }, orderBy: { recordedAt: "asc" } }),
    db.conditionEvaluation.findMany({ where: { shipmentId: id } }),
    db.adjudication.findMany({ where: { shipmentId: id }, orderBy: { createdAt: "desc" } }),
    db.dispute.findMany({ where: { shipmentId: id }, orderBy: { createdAt: "desc" } }),
    db.settlement.findMany({ where: { shipmentId: id } }),
    orgNames([sla.shipperOrgId, sla.carrierOrgId]),
  ]);
  const plans = s.status === "EVIDENCE_LOCKED" ? await planMeasurements(ctx, id) : [];
  const gps = readings.filter((r) => r.kind === "GPS" && r.lat != null && r.lng != null);
  const temps = readings.filter((r) => r.kind === "TEMPERATURE" && r.temperature != null);
  const route = (sla.approvedRoute as LatLng[] | null) ?? null;
  const deviations = route && route.length > 1 ? deviationSegments(gps.map((g) => ({ lat: g.lat!, lng: g.lng!, at: g.recordedAt })), route, sla.corridorWidthM ?? 500) : [];
  const tempCond = sla.conditions.find((c) => c.metric === "temperature_milli_c");
  const band = tempCond
    ? {
        low: tempCond.operator === "between" || tempCond.operator?.startsWith("greater") ? Number(tempCond.thresholdA) / 1000 : null,
        high: tempCond.operator === "between" ? Number(tempCond.thresholdB) / 1000 : tempCond.operator?.startsWith("less") ? Number(tempCond.thresholdA) / 1000 : null,
      }
    : null;
  const unregistered = evidence.filter((e) => e.verificationState !== "REGISTERED_ON_CHAIN" && e.verificationState !== "REJECTED");
  const collecting = ["CREATED", "IN_TRANSIT", "DELIVERED"].includes(s.status);
  const allEvaluated = sla.conditions.every((c) => evaluations.some((e) => e.conditionId === c.id && e.status !== "NOT_EVALUATED"));
  const webAllowed = [...new Set(sla.conditions.flatMap((c) => c.allowedDomains))];
  const openDispute = disputes.find((d) => d.status === "OPEN_ON_CHAIN");
  const triggered = (s.consequences as { condition_id: string; consequence: string }[] | null) ?? [];
  const canAct = !!role && !!walletRole;

  let nextStep: React.ReactNode = null;
  if (canAct) {
    if (s.status === "DRAFT") nextStep = <GetChainAction url={`/api/shipments/${id}/chain?method=create_shipment`} label="Record shipment on GenLayer" />;
    else if (s.status === "CREATED" && walletRole === "CARRIER") nextStep = <GetChainAction url={`/api/shipments/${id}/chain?method=start_trip`} label="Start trip" />;
    else if (s.status === "DELIVERED") nextStep = <GetChainAction url={`/api/shipments/${id}/chain?method=close_evidence_collection`} label="Seal my evidence" confirmText="After both parties seal (or the evidence window ends) no further evidence can be added. Continue?" />;
    else if (s.status === "EVIDENCE_LOCKED" && allEvaluated) nextStep = <GetChainAction url={`/api/shipments/${id}/chain?method=finalize_shipment`} label="Finalize SLA result" />;
  }

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/shipments">Shipments</Link>}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {s.reference || s.id} <StatusBadge status={s.status} />
            {s.finalOutcome ? <StatusBadge status={s.finalOutcome} /> : null}
          </span>
        }
        description={
          <span>
            SLA <Link className="font-medium text-navy-700 hover:underline" href={`/slas/${sla.id}`}>{sla.name}</Link> · Carrier {sla.carrierOrgId ? names.get(sla.carrierOrgId) : shortHash(sla.carrierWallet)} · ID <Mono>{s.id}</Mono>
          </span>
        }
        actions={
          <>
            {s.status !== "DRAFT" ? <SyncButton url={`/api/shipments/${id}?sync=1`} /> : null}
            {nextStep}
          </>
        }
      />
      {role && !walletRole ? (
        <div className="mb-4">
          <Callout tone="warn">Your organization is a party to this shipment, but on-chain actions must be signed by the wallet named in the SLA ({shortHash(sla.shipperWallet)} or {shortHash(sla.carrierWallet)}).</Callout>
        </div>
      ) : null}
      {s.status === "DELIVERED" ? (
        <div className="mb-4">
          <Callout tone="info" title="Delivery recorded — evidence window open">
            Both parties can still add evidence. Evidence locks when both have sealed, or when the {sla.evidenceWindowHours}-hour evidence window has passed and either party seals.
          </Callout>
        </div>
      ) : null}

      <Tabs
        tabs={[
          {
            id: "conditions",
            label: "Conditions",
            content: (
              <Card>
                <CardHeader title="Condition status" description="Deterministic conditions are compared on-chain in contract code. Judgment conditions are decided by GenLayer validator consensus." />
                <Table>
                  <thead>
                    <tr>
                      <Th>Condition</Th>
                      <Th>Type</Th>
                      <Th>Status</Th>
                      <Th>Result</Th>
                      <Th>Evidence</Th>
                      <Th>Source</Th>
                      <Th>Evaluated</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {sla.conditions.map((c) => {
                      const ev = evaluations.find((e) => e.conditionId === c.id);
                      const adj = adjudications.find((a) => a.conditionId === c.id);
                      const plan = plans.find((p) => p.conditionId === c.id);
                      const pending = adj && ["REQUESTED", "CONSENSUS_PENDING"].includes(adj.status) && (!ev || ev.status === "NOT_EVALUATED");
                      const status = pending ? "PENDING_ADJUDICATION" : (ev?.status ?? "NOT_EVALUATED");
                      const metric = c.metric ? METRICS[c.metric] : undefined;
                      return (
                        <tr key={c.id}>
                          <Td className="max-w-xs">
                            <div className="font-medium text-slate-900">{c.title}</div>
                            <div className="text-xs text-slate-500">{c.conditionType === "DETERMINISTIC" ? describeRule(c) : c.clause}</div>
                          </Td>
                          <Td>
                            <Badge tone={c.conditionType === "JUDGMENT" ? "info" : "navy"}>{humanize(c.conditionType)}</Badge>
                          </Td>
                          <Td>
                            <StatusBadge status={status} />
                          </Td>
                          <Td className="text-xs">
                            {ev && ev.status !== "NOT_EVALUATED" ? (
                              c.conditionType === "DETERMINISTIC" && metric ? (
                                ev.sampleCount ? (
                                  <span>
                                    {fromBaseUnits(metric, ev.observedLow)}
                                    {ev.observedHigh !== ev.observedLow ? ` – ${fromBaseUnits(metric, ev.observedHigh)}` : ""} ({ev.sampleCount} {ev.sampleCount === 1 ? "sample" : "samples"})
                                  </span>
                                ) : (
                                  "No qualifying data"
                                )
                              ) : (
                                <span>{humanize(ev.reasonCode)}</span>
                              )
                            ) : plan ? (
                              <span className="text-slate-500">
                                Preview: {humanize(plan.previewOutcome)}
                                {plan.notes.length ? <span className="block text-warn-700">{plan.notes.join("; ")}</span> : null}
                              </span>
                            ) : (
                              "—"
                            )}
                          </Td>
                          <Td className="text-xs">{ev?.evidenceUsed.length ? ev.evidenceUsed.map((k) => <Mono key={k} className="block">{k}</Mono>) : "—"}</Td>
                          <Td className="text-xs">{c.conditionType === "DETERMINISTIC" ? "Contract rule" : "GenLayer consensus"}</Td>
                          <Td className="whitespace-nowrap text-xs">{fmtDate(ev?.evaluatedAt)}</Td>
                          <Td className="text-right">
                            {canAct && s.status === "EVIDENCE_LOCKED" && (!ev || ev.status === "NOT_EVALUATED") ? (
                              c.conditionType === "DETERMINISTIC" ? (
                                <GetChainAction url={`/api/shipments/${id}/measurements?conditionId=${c.id}`} label="Record measurement" variant="secondary" />
                              ) : !pending ? (
                                <PostChainAction url={`/api/shipments/${id}/adjudications`} body={{ conditionId: c.id }} label="Request adjudication" variant="secondary" />
                              ) : null
                            ) : null}
                            {adj ? (
                              <Link className="mt-1 block text-xs text-navy-700 hover:underline" href={`/adjudications/${adj.id}`}>
                                View adjudication
                              </Link>
                            ) : null}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
                {s.status === "EVIDENCE_LOCKED" && !allEvaluated ? (
                  <CardBody>
                    <p className="text-xs text-slate-500">Previews are computed locally from registered evidence and are not results. The recorded outcome is decided by the contract.</p>
                  </CardBody>
                ) : null}
              </Card>
            ),
          },
          {
            id: "evidence",
            label: `Evidence (${evidence.length})`,
            content: (
              <div className="space-y-6">
                <Card>
                  <CardHeader title="Evidence register" description="Files stay in evidence storage. GenLayer records the SHA-256 hash, type, time and summary." />
                  {evidence.length === 0 ? (
                    <p className="px-5 py-6 text-sm text-slate-500">No evidence has been submitted for this shipment.</p>
                  ) : (
                    <Table>
                      <thead>
                        <tr>
                          <Th>Evidence</Th>
                          <Th>Source</Th>
                          <Th>Captured</Th>
                          <Th>Content hash</Th>
                          <Th>Classification</Th>
                          <Th>State</Th>
                          <Th />
                        </tr>
                      </thead>
                      <tbody>
                        {evidence.map((e) => (
                          <tr key={e.id}>
                            <Td className="max-w-sm">
                              <div className="font-medium text-slate-900">{EVIDENCE_TYPE_LABELS[e.type]}</div>
                              <Mono className="text-slate-400">{e.evidenceKey}</Mono>
                              {e.summary ? <p className="mt-1 line-clamp-3 text-xs text-slate-600">{e.summary}</p> : null}
                              {e.publicUri ? <p className="mt-1 truncate text-xs text-info-700">{e.publicUri}</p> : null}
                            </Td>
                            <Td className="text-xs">{humanize(e.source)}</Td>
                            <Td className="whitespace-nowrap text-xs">{fmtDate(e.capturedAt)}</Td>
                            <Td>
                              <Mono>{shortHash(e.contentHash, 8, 6)}</Mono>
                            </Td>
                            <Td className="text-xs">{humanize(e.classification)}</Td>
                            <Td>
                              <StatusBadge status={e.verificationState} />
                            </Td>
                            <Td className="text-right">
                              {e.storageReference ? (
                                <a className="mr-3 text-xs text-navy-700 hover:underline" href={`/api/evidence/${e.id}/file`} target="_blank" rel="noreferrer">
                                  File
                                </a>
                              ) : null}
                              {canAct && collecting && e.verificationState !== "REGISTERED_ON_CHAIN" && e.verificationState !== "REJECTED" ? (
                                <GetChainAction url={`/api/evidence/${e.id}/chain`} label="Register on GenLayer" variant="secondary" />
                              ) : null}
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>
                {canAct && (collecting || s.status === "DRAFT") ? (
                  <Card>
                    <CardHeader title="Add evidence" />
                    <CardBody>
                      {s.status === "DRAFT" ? <p className="mb-3 text-xs text-warn-700">Evidence can be added now, but can only be registered once the shipment is recorded on GenLayer.</p> : null}
                      <EvidenceUploader shipmentId={id} webAllowed={webAllowed} />
                    </CardBody>
                  </Card>
                ) : null}
                {unregistered.length > 0 && !collecting && s.status !== "DRAFT" ? <Callout tone="warn">{unregistered.length} evidence record(s) were never registered on-chain and cannot be used in evaluation.</Callout> : null}
              </div>
            ),
          },
          {
            id: "journey",
            label: "Journey",
            content: (
              <Card>
                <CardHeader title="Journey" description={route ? `Approved corridor: ±${sla.corridorWidthM ?? 500} m around ${route.length} waypoints` : "No approved route defined in the SLA"} />
                <CardBody>
                  {gps.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">No GPS evidence has been submitted.</p>
                  ) : (
                    <>
                      <JourneyMap
                        actual={gps.map((g) => ({ lat: g.lat!, lng: g.lng!, at: g.recordedAt.toISOString() }))}
                        approved={route}
                        destination={sla.destinationLat != null && sla.destinationLng != null ? { lat: sla.destinationLat, lng: sla.destinationLng, radiusM: sla.destinationRadiusM } : null}
                        deviations={deviations}
                      />
                      {deviations.length ? (
                        <div className="mt-4">
                          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Deviation segments</h4>
                          <Table>
                            <thead>
                              <tr>
                                <Th>From</Th>
                                <Th>To</Th>
                                <Th className="text-right">Max distance from corridor centre</Th>
                                <Th className="text-right">GPS fixes</Th>
                              </tr>
                            </thead>
                            <tbody>
                              {deviations.map((d, i) => (
                                <tr key={i}>
                                  <Td>{fmtDate(d.from)}</Td>
                                  <Td>{fmtDate(d.to)}</Td>
                                  <Td className="tabular text-right">{d.maxDistanceM.toLocaleString()} m</Td>
                                  <Td className="tabular text-right">{d.points.length}</Td>
                                </tr>
                              ))}
                            </tbody>
                          </Table>
                        </div>
                      ) : route ? (
                        <p className="mt-3 text-sm text-ok-700">All recorded GPS fixes are inside the approved corridor.</p>
                      ) : null}
                    </>
                  )}
                </CardBody>
              </Card>
            ),
          },
          {
            id: "telemetry",
            label: "Telemetry",
            content: (
              <Card>
                <CardHeader title="Temperature" description={tempCond ? describeRule(tempCond) : "No temperature condition in this SLA"} />
                <CardBody>
                  {temps.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">No temperature readings have been submitted.</p>
                  ) : (
                    <>
                      <TemperatureChart readings={temps.map((t) => ({ at: t.recordedAt.toISOString(), t: t.temperature! }))} band={band} />
                      <KeyValue
                        className="mt-4 sm:grid-cols-4"
                        items={[
                          ["Readings", temps.length.toLocaleString()],
                          ["Minimum", `${Math.min(...temps.map((t) => t.temperature!)).toFixed(2)} °C`],
                          ["Maximum", `${Math.max(...temps.map((t) => t.temperature!)).toFixed(2)} °C`],
                          ["Span", `${fmtDate(temps[0].recordedAt)} – ${fmtDate(temps[temps.length - 1].recordedAt)}`],
                        ]}
                      />
                    </>
                  )}
                </CardBody>
              </Card>
            ),
          },
          {
            id: "delivery",
            label: "Delivery",
            content: (
              <Card>
                <CardHeader title="Delivery" />
                <CardBody className="space-y-5">
                  <KeyValue
                    items={[
                      ["Origin", s.origin],
                      ["Destination", s.destination],
                      ["Scheduled pickup", fmtDate(s.scheduledPickup)],
                      ["Scheduled delivery", fmtDate(s.scheduledDelivery)],
                      ["Trip started (on-chain)", fmtDate(s.startedAt)],
                      ["Delivered (carrier-recorded)", fmtDate(s.deliveredAt)],
                      ["Evidence locked", fmtDate(s.lockedAt)],
                      ["Vehicle", s.vehicle ? `${s.vehicle.registration}${s.vehicle.label ? ` — ${s.vehicle.label}` : ""}` : "Not assigned"],
                      ["Driver (private)", s.driver?.name ?? "Not assigned"],
                      ["Manifest hash", <Mono key="m">{s.manifestHash}</Mono>],
                    ]}
                  />
                  {s.status === "IN_TRANSIT" && walletRole === "CARRIER" ? (
                    <DeliveryForm
                      shipmentId={id}
                      podOptions={evidence.filter((e) => e.type === "EPOD" && e.verificationState === "REGISTERED_ON_CHAIN").map((e) => ({ id: e.id, label: `${e.evidenceKey}` }))}
                    />
                  ) : null}
                </CardBody>
              </Card>
            ),
          },
          {
            id: "adjudication",
            label: `Adjudication (${adjudications.length})`,
            content: (
              <Card>
                {adjudications.length === 0 ? (
                  <p className="px-5 py-6 text-sm text-slate-500">No judgment conditions have been sent to GenLayer for this shipment.</p>
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Question</Th>
                        <Th>Status</Th>
                        <Th>Decision</Th>
                        <Th>Transaction</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {adjudications.map((a) => (
                        <tr key={a.id}>
                          <Td className="max-w-md">
                            <Link className="font-medium text-navy-700 hover:underline" href={`/adjudications/${a.id}`}>
                              {a.question}
                            </Link>
                          </Td>
                          <Td>
                            <StatusBadge status={a.status} />
                          </Td>
                          <Td>{a.outcome ? <StatusBadge status={a.outcome} /> : "—"}</Td>
                          <Td>
                            <Mono>{shortHash(a.txHash)}</Mono>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            ),
          },
          {
            id: "settlement",
            label: "Settlement",
            content: (
              <div className="space-y-6">
                <Card>
                  <CardHeader title="Outcome and consequences" />
                  <CardBody>
                    {!s.finalOutcome ? (
                      <p className="text-sm text-slate-500">The SLA result has not been finalized.</p>
                    ) : (
                      <>
                        <div className="mb-4 flex items-center gap-3">
                          <span className="text-sm text-slate-600">Final SLA result</span>
                          <StatusBadge status={s.finalOutcome} />
                          <span className="text-xs text-slate-500">finalized {fmtDate(s.finalizedAt)}</span>
                        </div>
                        {triggered.length === 0 ? (
                          <p className="mb-4 text-sm text-slate-500">No consequence was triggered.</p>
                        ) : (
                          <div className="mb-5">
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Triggered consequences (recorded on-chain)</h4>
                            <ul className="space-y-1 text-sm">
                              {triggered.map((t) => (
                                <li key={t.condition_id} className="flex items-center gap-2">
                                  <Badge tone={t.consequence === "FLAG_FOR_REVIEW" ? "warn" : "bad"}>{humanize(t.consequence)}</Badge>
                                  <span className="text-slate-700">{sla.conditions.find((c) => c.conditionKey === t.condition_id)?.title ?? t.condition_id}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {settlements.length === 0 ? (
                          <p className="text-sm text-slate-500">No monetary consequence was triggered, so there is nothing to settle.</p>
                        ) : (
                          <Table>
                            <thead>
                              <tr>
                                <Th>Consequence</Th>
                                <Th>Amount (agreed terms)</Th>
                                <Th>Payment status</Th>
                                <Th>Transaction</Th>
                              </tr>
                            </thead>
                            <tbody>
                              {settlements.map((st) => (
                                <tr key={st.id}>
                                  <Td>{humanize(st.consequence)}</Td>
                                  <Td className="tabular">{st.amount ? `${st.amount} ${st.asset ?? ""}` : "—"}</Td>
                                  <Td>
                                    <StatusBadge status={st.status} />
                                  </Td>
                                  <Td>
                                    <Mono>{st.txHash ? shortHash(st.txHash) : "—"}</Mono>
                                  </Td>
                                </tr>
                              ))}
                            </tbody>
                          </Table>
                        )}
                        {settlements.some((st) => st.status === "NOT_CONFIGURED") ? (
                          <p className="mt-3 text-xs text-slate-500">No payment adapter is configured. Consequences are recorded for your finance process; FleetSLA has not moved any funds.</p>
                        ) : null}
                      </>
                    )}
                  </CardBody>
                </Card>
                {s.status === "FINALIZED" && canAct ? (
                  <Card>
                    <CardHeader title="Dispute this result" description={`Available for ${sla.disputeWindowHours} hours after finalization.`} />
                    <CardBody>
                      <DisputeForm shipmentId={id} />
                    </CardBody>
                  </Card>
                ) : null}
                {s.status === "DISPUTED" && canAct && openDispute ? (
                  <Card>
                    <CardHeader title="Resolve dispute" description="Mutual resolution — no single party or administrator can change the outcome." />
                    <CardBody>
                      <ResolutionForm disputeId={openDispute.id} />
                    </CardBody>
                  </Card>
                ) : null}
              </div>
            ),
          },
          {
            id: "activity",
            label: "Activity",
            content: (
              <Card>
                <CardBody>
                  <AuditTimeline entities={[{ type: "shipment", id }, ...evidence.map((e) => ({ type: "evidence", id: e.id })), ...adjudications.map((a) => ({ type: "adjudication", id: a.id })), ...disputes.map((d) => ({ type: "dispute", id: d.id }))]} />
                </CardBody>
              </Card>
            ),
          },
        ]}
      />
      {!role ? (
        <div className="mt-6">
          <ButtonLink href="/shipments" variant="secondary">
            Back
          </ButtonLink>
        </div>
      ) : null}
    </>
  );
}
