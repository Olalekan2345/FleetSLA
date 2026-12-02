import Link from "next/link";
import { Scale } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { shipmentVisibilityWhere } from "@/lib/tenancy";
import { Card, EmptyState, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate, humanize, shortHash } from "@/lib/utils";

export const metadata = { title: "Adjudications" };

export default async function AdjudicationsPage() {
  const ctx = await requireAuth();
  const list = await db.adjudication.findMany({
    where: { shipment: shipmentVisibilityWhere(ctx) },
    include: { condition: { select: { title: true } }, shipment: { select: { id: true, reference: true } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <>
      <PageHeader title="Adjudications" description="Judgment conditions decided by GenLayer validators. Each decision required independent agreement on the outcome." />
      <Card>
        {list.length === 0 ? (
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="No adjudications yet."
            description="When a shipment's evidence is locked, judgment conditions (for example, whether a route deviation was justified) can be sent to GenLayer for a decision."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Condition</Th>
                <Th>Shipment</Th>
                <Th>Status</Th>
                <Th>Decision</Th>
                <Th>Reason</Th>
                <Th>Requested</Th>
                <Th>Transaction</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <Td>
                    <Link className="font-medium text-navy-700 hover:underline" href={`/adjudications/${a.id}`}>
                      {a.condition.title}
                    </Link>
                  </Td>
                  <Td>
                    <Link className="hover:underline" href={`/shipments/${a.shipment.id}`}>
                      {a.shipment.reference || a.shipment.id}
                    </Link>
                  </Td>
                  <Td>
                    <StatusBadge status={a.status} />
                  </Td>
                  <Td>{a.outcome ? <StatusBadge status={a.outcome} /> : "—"}</Td>
                  <Td className="text-xs">{humanize(a.reasonCode)}</Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDate(a.createdAt)}</Td>
                  <Td>
                    <Mono>{shortHash(a.txHash)}</Mono>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
