import Link from "next/link";
import { FileText, Inbox } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { getOverviewMetrics } from "@/lib/services/overview";
import { db } from "@/lib/db";
import { shipmentVisibilityWhere } from "@/lib/tenancy";
import { ButtonLink, Callout, Card, CardHeader, EmptyState, PageHeader, Stat, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const ctx = await requireAuth();
  const m = await getOverviewMetrics(ctx);
  const recent = await db.auditEvent.findMany({ where: { orgId: { in: ctx.orgIds } }, orderBy: { createdAt: "desc" }, take: 8 });
  const attention = await db.shipment.findMany({
    where: { AND: [shipmentVisibilityWhere(ctx), { OR: [{ status: "EVIDENCE_LOCKED" }, { finalOutcome: { in: ["BREACH", "PARTIAL_BREACH"] }, status: "FINALIZED" }] }] },
    include: { sla: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
    take: 6,
  });

  if (m.slaCount === 0 && m.pendingInvitations === 0) {
    return (
      <>
        <PageHeader title="Overview" />
        <Card>
          <EmptyState
            icon={<Inbox className="h-6 w-6" />}
            title="No active shipments yet."
            description="Create your first SLA to begin monitoring service compliance."
            action={<ButtonLink href="/slas/new">Create SLA</ButtonLink>}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Overview" description="Live figures calculated from your agreements, shipments and GenLayer decisions." actions={<ButtonLink href="/slas/new">Create SLA</ButtonLink>} />
      {m.pendingInvitations > 0 ? (
        <div className="mb-6">
          <Callout tone="warn" title={`${m.pendingInvitations} agreement${m.pendingInvitations === 1 ? "" : "s"} awaiting your acceptance`}>
            A shipper has proposed terms to your wallet. <Link className="font-medium underline" href="/slas">Review SLAs</Link>
          </Callout>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Active shipments" value={m.activeShipments} hint={`${m.shipmentCount} total`} />
        <Stat label="Open adjudications" value={m.openAdjudications} hint="Awaiting validator consensus" />
        <Stat
          label="SLA compliance rate"
          value={m.complianceRate === null ? "—" : `${(m.complianceRate * 100).toFixed(1)}%`}
          hint={m.complianceRate === null ? "No finalized shipments yet" : `${m.passedShipments} of ${m.finalizedShipments} finalized shipments passed`}
        />
        <Stat label="Breaches requiring action" value={m.breachesRequiringAction} hint="Breach or partial breach, not yet resolved" />
        <Stat label="Evidence awaiting review" value={m.evidenceAwaitingReview} hint="Uploaded but not registered on-chain" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Needs attention" description="Shipments ready for evaluation or with a breach outcome" />
          {attention.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">Nothing needs attention right now.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Shipment</Th>
                  <Th>SLA</Th>
                  <Th>Status</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {attention.map((s) => (
                  <tr key={s.id}>
                    <Td>
                      <Link className="font-medium text-navy-700 hover:underline" href={`/shipments/${s.id}`}>
                        {s.reference || s.id}
                      </Link>
                    </Td>
                    <Td>{s.sla.name}</Td>
                    <Td>
                      <StatusBadge status={s.status} />
                    </Td>
                    <Td>{s.finalOutcome ? <StatusBadge status={s.finalOutcome} /> : "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Recent activity" />
          {recent.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800">{e.type.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</div>
                    <div className="truncate text-xs text-slate-500">
                      {e.reference ? `${e.reference} · ` : ""}
                      {fmtDate(e.createdAt)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
