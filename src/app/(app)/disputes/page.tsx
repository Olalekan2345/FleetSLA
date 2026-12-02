import Link from "next/link";
import { Gavel } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { shipmentVisibilityWhere } from "@/lib/tenancy";
import { Card, EmptyState, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate, shortHash } from "@/lib/utils";

export const metadata = { title: "Disputes" };

export default async function DisputesPage() {
  const ctx = await requireAuth();
  const disputes = await db.dispute.findMany({
    where: { shipment: shipmentVisibilityWhere(ctx) },
    include: { shipment: { select: { id: true, reference: true, finalOutcome: true, status: true } } },
    orderBy: { createdAt: "desc" },
  });
  const appeals = await db.adjudication.findMany({
    where: { shipment: shipmentVisibilityWhere(ctx), appealTxHash: { not: null } },
    include: { condition: { select: { title: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <>
      <PageHeader title="Disputes" description="Challenges to finalized results. A dispute never silently changes a recorded decision: the outcome changes only when both parties sign the same resolution." />
      <Card>
        {disputes.length === 0 ? (
          <EmptyState icon={<Gavel className="h-6 w-6" />} title="No disputes." description="A party can open a dispute from a finalized shipment during the SLA's dispute period." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Shipment</Th>
                <Th>Opened by</Th>
                <Th>Opened</Th>
                <Th>Recorded outcome</Th>
                <Th>Dispute status</Th>
                <Th>Statement hash</Th>
              </tr>
            </thead>
            <tbody>
              {disputes.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <Link className="font-medium text-navy-700 hover:underline" href={`/shipments/${d.shipment.id}#settlement`}>
                      {d.shipment.reference || d.shipment.id}
                    </Link>
                  </Td>
                  <Td>
                    <Mono>{shortHash(d.openedByWallet)}</Mono>
                  </Td>
                  <Td className="whitespace-nowrap">{fmtDate(d.createdAt)}</Td>
                  <Td>{d.shipment.finalOutcome ? <StatusBadge status={d.shipment.finalOutcome} /> : "—"}</Td>
                  <Td>
                    <StatusBadge status={d.shipment.status === "RESOLVED" ? "RESOLVED" : d.status === "OPEN_ON_CHAIN" ? "DISPUTED" : "DRAFT"} />
                  </Td>
                  <Td>
                    <Mono>{shortHash(d.statementHash, 8, 6)}</Mono>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {appeals.length ? (
        <Card className="mt-6">
          <Table>
            <thead>
              <tr>
                <Th>Appealed adjudication</Th>
                <Th>Appeal status</Th>
                <Th>Appeal transaction</Th>
              </tr>
            </thead>
            <tbody>
              {appeals.map((a) => (
                <tr key={a.id}>
                  <Td>
                    <Link className="text-navy-700 hover:underline" href={`/adjudications/${a.id}`}>
                      {a.condition.title}
                    </Link>
                  </Td>
                  <Td>{a.appealStatus}</Td>
                  <Td>
                    <Mono>{shortHash(a.appealTxHash)}</Mono>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </>
  );
}
