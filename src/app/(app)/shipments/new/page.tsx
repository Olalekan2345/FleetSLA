import { requireOrg } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { slaVisibilityWhere } from "@/lib/tenancy";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { NewShipmentForm } from "./form";

export const metadata = { title: "Create shipment" };

export default async function NewShipmentPage({ searchParams }: { searchParams: Promise<{ sla?: string }> }) {
  const ctx = await requireOrg();
  const { sla } = await searchParams;
  const slas = await db.sla.findMany({ where: { AND: [slaVisibilityWhere(ctx), { status: "ACTIVE" }] }, select: { id: true, name: true, origin: true, destination: true }, orderBy: { name: "asc" } });
  const vehicles = await db.vehicle.findMany({ where: { orgId: { in: ctx.orgIds } }, select: { id: true, registration: true, label: true } });
  const drivers = await db.driver.findMany({ where: { orgId: { in: ctx.orgIds } }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader eyebrow="Shipments" title="Create shipment" description="A shipment is one trip performed under an accepted SLA." />
      {slas.length === 0 ? (
        <Card>
          <EmptyState title="No active SLAs." description="A shipment needs an SLA that the carrier has accepted. Create one, or ask your counterparty to accept a proposed SLA." action={<ButtonLink href="/slas">Go to SLAs</ButtonLink>} />
        </Card>
      ) : (
        <NewShipmentForm slas={slas} vehicles={vehicles} drivers={drivers} initialSla={sla} />
      )}
    </>
  );
}
