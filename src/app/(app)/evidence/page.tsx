import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { shipmentVisibilityWhere } from "@/lib/tenancy";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import { Card, EmptyState, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate, humanize, shortHash } from "@/lib/utils";

export const metadata = { title: "Evidence" };

export default async function EvidencePage() {
  const ctx = await requireAuth();
  const evidence = await db.evidence.findMany({
    where: { shipment: shipmentVisibilityWhere(ctx) },
    include: { shipment: { select: { id: true, reference: true } } },
    orderBy: { receivedAt: "desc" },
    take: 500,
  });
  return (
    <>
      <PageHeader title="Evidence" description="Every evidence record across your shipments, with its integrity hash and on-chain registration state." />
      <Card>
        {evidence.length === 0 ? (
          <EmptyState icon={<FileCheck2 className="h-6 w-6" />} title="No evidence yet." description="Evidence is added from a shipment: upload ePODs, photos and documents, import telemetry CSVs, or connect an integration." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Evidence</Th>
                <Th>Shipment</Th>
                <Th>Source</Th>
                <Th>Captured</Th>
                <Th>Received</Th>
                <Th>Hash</Th>
                <Th>Classification</Th>
                <Th>Verification</Th>
              </tr>
            </thead>
            <tbody>
              {evidence.map((e) => (
                <tr key={e.id}>
                  <Td>
                    <div className="font-medium">{EVIDENCE_TYPE_LABELS[e.type]}</div>
                    <Mono className="text-slate-400">{e.evidenceKey}</Mono>
                  </Td>
                  <Td>
                    <Link className="text-navy-700 hover:underline" href={`/shipments/${e.shipment.id}#evidence`}>
                      {e.shipment.reference || e.shipment.id}
                    </Link>
                  </Td>
                  <Td className="text-xs">
                    {humanize(e.source)}
                    {e.sourceReference ? <div className="max-w-48 truncate text-slate-400">{e.sourceReference}</div> : null}
                  </Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDate(e.capturedAt)}</Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDate(e.receivedAt)}</Td>
                  <Td>
                    <Mono>{shortHash(e.contentHash, 8, 6)}</Mono>
                  </Td>
                  <Td className="text-xs">{humanize(e.classification)}</Td>
                  <Td>
                    <StatusBadge status={e.verificationState} />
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
