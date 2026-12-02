import { requireOrg, isAdmin } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { Badge, Card, CardBody, CardHeader, Mono, PageHeader, Table, Td, Th } from "@/components/ui";
import { fmtDate } from "@/lib/utils";
import { NewIntegration } from "./new-integration";

export const metadata = { title: "Integrations" };

const BUILT_IN = [
  { name: "Manual upload", desc: "Photos, ePODs, documents and written records uploaded from a shipment page. Files are type-checked and hashed (SHA-256)." },
  { name: "CSV import", desc: "Telemetry exports from any logger or telematics portal. Columns: timestamp, temperature_c and/or lat, lng." },
  { name: "Generic REST telemetry", desc: "Pull readings from an HTTPS endpoint returning CSV or JSON { readings: [...] }. SSRF-protected: public hosts only, no redirects." },
  { name: "Signed webhook", desc: "Push evidence from your systems. Requests are HMAC-SHA256 signed and de-duplicated by delivery id." },
];

export default async function IntegrationsPage() {
  const ctx = await requireOrg();
  const list = await db.integration.findMany({ where: { orgId: ctx.activeOrgId }, orderBy: { createdAt: "desc" } });
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  return (
    <>
      <PageHeader title="Integrations" description="FleetSLA is hardware-agnostic. Evidence from any source is normalised into the same evidence model." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {BUILT_IN.map((b) => (
          <Card key={b.name} className="px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">{b.name}</span>
              <Badge tone="ok">Available</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">{b.desc}</p>
          </Card>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">Vendor-specific connectors (for example Geotab or Samsara) are not included. They can be built on the EvidenceProvider interface — see docs/INTEGRATIONS.md.</p>

      <Card className="mt-6">
        <CardHeader title="Configured connections" />
        {list.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">No REST or webhook connections configured.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Type</Th>
                <Th>Endpoint</Th>
                <Th>Last sync</Th>
                <Th>Last error</Th>
              </tr>
            </thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id}>
                  <Td className="font-medium">{i.name}</Td>
                  <Td>{i.kind === "webhook" ? "Signed webhook" : "REST telemetry"}</Td>
                  <Td>
                    <Mono>{i.kind === "webhook" ? `${appUrl}/api/webhooks/${i.id}` : (i.config as { url?: string }).url}</Mono>
                  </Td>
                  <Td className="whitespace-nowrap">{fmtDate(i.lastSyncAt)}</Td>
                  <Td className="max-w-xs text-xs text-bad-600">{i.lastError ?? ""}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {isAdmin(ctx, ctx.activeOrgId) ? (
        <Card className="mt-6">
          <CardHeader title="Add connection" />
          <CardBody>
            <NewIntegration />
          </CardBody>
        </Card>
      ) : null}
    </>
  );
}
