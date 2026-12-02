import Link from "next/link";
import { Truck } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { listShipments } from "@/lib/services/shipments";
import { orgNames } from "@/lib/services/slas";
import { ButtonLink, Card, EmptyState, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate, shortHash } from "@/lib/utils";

export const metadata = { title: "Shipments" };

export default async function ShipmentsPage() {
  const ctx = await requireAuth();
  const shipments = await listShipments(ctx);
  const names = await orgNames(shipments.map((s) => s.sla.carrierOrgId));
  return (
    <>
      <PageHeader title="Shipments" description="Trips performed under accepted SLAs, with their evidence and results." actions={<ButtonLink href="/shipments/new">Create shipment</ButtonLink>} />
      <Card>
        {shipments.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-6 w-6" />}
            title="No shipments yet."
            description="Shipments are created under an SLA the carrier has accepted. Once created, evidence can be collected and evaluated against its conditions."
            action={<ButtonLink href="/shipments/new">Create shipment</ButtonLink>}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Shipment ID</Th>
                <Th>SLA</Th>
                <Th>Origin</Th>
                <Th>Destination</Th>
                <Th>Carrier</Th>
                <Th>Vehicle</Th>
                <Th>Scheduled delivery</Th>
                <Th>Status</Th>
                <Th>SLA result</Th>
              </tr>
            </thead>
            <tbody>
              {shipments.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/shipments/${s.id}`} className="font-medium text-navy-700 hover:underline">
                      {s.reference || s.id}
                    </Link>
                    {s.reference ? (
                      <div>
                        <Mono className="text-slate-400">{s.id}</Mono>
                      </div>
                    ) : null}
                  </Td>
                  <Td>
                    <Link href={`/slas/${s.sla.id}`} className="hover:underline">
                      {s.sla.name}
                    </Link>
                  </Td>
                  <Td>{s.origin ?? "—"}</Td>
                  <Td>{s.destination ?? "—"}</Td>
                  <Td>{s.sla.carrierOrgId ? names.get(s.sla.carrierOrgId) : <Mono>{shortHash(s.sla.carrierWallet)}</Mono>}</Td>
                  <Td>{s.vehicle?.registration ?? "—"}</Td>
                  <Td className="whitespace-nowrap">{fmtDate(s.scheduledDelivery)}</Td>
                  <Td>
                    <StatusBadge status={s.status} />
                  </Td>
                  <Td>{s.finalOutcome ? <StatusBadge status={s.finalOutcome} /> : <span className="text-slate-400">Pending</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
