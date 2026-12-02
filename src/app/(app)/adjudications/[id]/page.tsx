import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { getShipmentForUser, partyRoleFor } from "@/lib/tenancy";
import { getGenLayerConfig } from "@/config/genlayer";
import { NETWORKS } from "@/config/networks";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import { Callout, Card, CardBody, CardHeader, KeyValue, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { AppealButton } from "../../shipments/[id]/widgets";
import { fmtDate, humanize } from "@/lib/utils";
import type { EvidenceType } from "@/generated/prisma/client";

export const metadata = { title: "Adjudication" };

interface Snapshot {
  key: string;
  type: EvidenceType;
  hash: string;
  uri: string | null;
  summary: string;
}

export default async function AdjudicationPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth();
  const { id } = await params;
  const a = await db.adjudication.findUnique({ where: { id }, include: { condition: true } });
  if (!a) notFound();
  const shipment = await getShipmentForUser(ctx, a.shipmentId).catch(() => null);
  if (!shipment) notFound();
  const tx = a.txHash ? await db.chainTransaction.findUnique({ where: { hash: a.txHash } }) : null;
  const snapshot = (a.evidenceSnapshot as Snapshot[] | null) ?? [];
  const used = new Set(a.evidenceUsed);
  const webFacts = (a.webFacts as { evidence_id: string; status: string; relevant: boolean }[] | null) ?? [];
  const network = NETWORKS[a.network as keyof typeof NETWORKS];
  const cfg = getGenLayerConfig();
  const isParty = !!partyRoleFor(ctx, shipment.sla);
  const decided = a.status === "DECIDED" || a.status === "FINALIZED";

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/adjudications">Adjudications</Link>}
        title={a.condition.title}
        description={
          <>
            Shipment{" "}
            <Link className="font-medium text-navy-700 hover:underline" href={`/shipments/${shipment.id}`}>
              {shipment.reference || shipment.id}
            </Link>{" "}
            · SLA {shipment.sla.name}
          </>
        }
        actions={<StatusBadge status={a.status} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="SLA clause" description="Agreed by both parties; the authoritative text validators evaluated" />
            <CardBody>
              <blockquote className="border-l-4 border-navy-600 pl-4 text-slate-800">{a.clause}</blockquote>
              <p className="mt-4 text-sm text-slate-600">
                <span className="font-medium text-slate-800">Question adjudicated: </span>
                {a.question}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Decision" />
            <CardBody>
              {decided ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={a.outcome} className="px-3 py-1 text-sm" />
                    <span className="text-sm text-slate-600">Reason: {humanize(a.reasonCode)}</span>
                    {a.confidenceBp != null ? <span className="text-xs text-slate-500">Leader-reported confidence {(a.confidenceBp / 100).toFixed(0)}% (informational, not part of consensus)</span> : null}
                  </div>
                  {a.summary ? <p className="text-sm leading-relaxed text-slate-700">{a.summary}</p> : null}
                  <p className="text-xs text-slate-500">
                    Validators independently re-ran this evaluation and accepted the leader&apos;s decision only where the outcome matched exactly, the reason was equivalent, and the cited evidence materially overlapped.
                  </p>
                </div>
              ) : a.status === "FAILED" || a.status === "UNDETERMINED" ? (
                <Callout tone="bad" title={a.status === "UNDETERMINED" ? "Validators did not reach agreement" : "Execution failed"}>
                  No decision was recorded and nothing changed on-chain. {a.status === "UNDETERMINED" ? "This usually means the evidence is genuinely ambiguous; consider adding evidence (if still possible) or requesting again." : ""}
                </Callout>
              ) : (
                <Callout tone="warn" title="Awaiting consensus">
                  GenLayer validators are evaluating the clause against the submitted evidence. Track progress from the shipment page.
                </Callout>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Evidence submitted" description="The evidence registered on-chain when adjudication was requested. Highlighted rows were cited by the decision." />
            <Table>
              <thead>
                <tr>
                  <Th>Evidence</Th>
                  <Th>Summary (as seen by validators)</Th>
                  <Th>Hash</Th>
                </tr>
              </thead>
              <tbody>
                {snapshot.length === 0 ? (
                  <tr>
                    <Td colSpan={3} className="text-slate-500">
                      No evidence was registered.
                    </Td>
                  </tr>
                ) : (
                  snapshot.map((e) => (
                    <tr key={e.key} className={used.has(e.key) ? "bg-navy-50" : ""}>
                      <Td>
                        <div className="font-medium">{EVIDENCE_TYPE_LABELS[e.type] ?? e.type}</div>
                        <Mono>{e.key}</Mono>
                        {used.has(e.key) ? <div className="mt-1 text-xs font-medium text-navy-700">Cited</div> : null}
                        {webFacts.find((w) => w.evidence_id === e.key) ? (
                          <div className="mt-1 text-xs text-slate-500">
                            Web source: {webFacts.find((w) => w.evidence_id === e.key)!.status.toLowerCase()}, {webFacts.find((w) => w.evidence_id === e.key)!.relevant ? "relevant" : "not relevant"}
                          </div>
                        ) : null}
                      </Td>
                      <Td className="max-w-md text-xs text-slate-600">
                        {e.summary || <span className="italic text-slate-400">hash only</span>}
                        {e.uri ? <div className="mt-1 truncate text-info-700">{e.uri}</div> : null}
                      </Td>
                      <Td>
                        <Mono>{e.hash.slice(0, 16)}…</Mono>
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="GenLayer transaction" />
            <CardBody>
              <KeyValue
                className="sm:grid-cols-1"
                items={[
                  ["Network", network?.label ?? a.network],
                  ["Contract", <Mono key="c">{tx?.contractAddress ?? cfg.contractAddress}</Mono>],
                  ["Transaction hash", <Mono key="h">{a.txHash ?? "not submitted"}</Mono>],
                  ["Consensus status", tx?.statusName ?? tx?.status ?? "—"],
                  ["Execution result", tx?.executionDetail ?? "—"],
                  ["Decided", fmtDate(a.decidedAt)],
                  ["Requested", fmtDate(a.createdAt)],
                ]}
              />
              <p className="mt-4 text-xs text-slate-500">FleetSLA does not display individual validator identities or votes; consult the network explorer for protocol-level details.</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Appeal" />
            <CardBody className="space-y-3 text-sm text-slate-600">
              <p>
                If you believe validators erred, GenLayer&apos;s Optimistic Democracy lets either party appeal during the appeal window. A larger committee re-evaluates; FleetSLA has no separate appeal process and no
                administrator can override the decision.
              </p>
              {a.appealTxHash ? (
                <KeyValue className="sm:grid-cols-1" items={[["Appeal status", a.appealStatus], ["Appeal transaction", <Mono key="ap">{a.appealTxHash}</Mono>]]} />
              ) : isParty && a.txHash && decided && network?.supportsAppeals ? (
                <AppealButton adjudicationId={a.id} txHash={a.txHash as `0x${string}`} />
              ) : (
                <p className="text-xs text-slate-500">Appeal becomes available once a decision has been recorded.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
