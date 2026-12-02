import { requireOrg, isAdmin, canWrite } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { getGenLayerConfig } from "@/config/genlayer";
import { storageStatus } from "@/lib/storage";
import { getPaymentAdapter } from "@/lib/payments/adapter";
import { Card, CardBody, CardHeader, KeyValue, Mono, PageHeader, Table, Td, Th } from "@/components/ui";
import { fmtDate, humanize, shortHash } from "@/lib/utils";
import { AddMember, AddVehicle, AddDriver } from "./forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireOrg();
  const org = await db.organization.findUniqueOrThrow({
    where: { id: ctx.activeOrgId },
    include: { memberships: { include: { user: true }, orderBy: { createdAt: "asc" } }, vehicles: true, drivers: true },
  });
  const cfg = getGenLayerConfig();
  const storage = storageStatus();
  const admin = isAdmin(ctx, org.id);
  const writer = canWrite(ctx, org.id);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Organization" />
          <CardBody>
            <KeyValue items={[["Name", org.name], ["Role in agreements", humanize(org.kind)], ["Created", fmtDate(org.createdAt)], ["Setup completed", fmtDate(org.onboardingDoneAt)]]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="GenLayer network" />
          <CardBody>
            <KeyValue
              items={[
                ["Network", cfg.network.label],
                ["Chain ID", String(cfg.network.chainId)],
                ["RPC", <Mono key="r">{cfg.rpcUrl ?? "genlayer-js preset"}</Mono>],
                ["Contract", <Mono key="c">{cfg.contractAddress ?? "not configured"}</Mono>],
              ]}
            />
            {cfg.network.notes ? <p className="mt-3 text-xs text-slate-500">{cfg.network.notes}</p> : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Evidence storage" />
          <CardBody>
            <KeyValue items={[["Provider", storage.provider], ["Status", storage.configured ? "Configured" : "Not configured"], ["Location", <Mono key="l">{storage.detail}</Mono>]]} />
            <p className="mt-3 text-xs text-slate-500">Configured through environment variables (EVIDENCE_STORAGE, S3_*). Credentials are never stored in the database or on-chain.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Payments" />
          <CardBody>
            <KeyValue items={[["Adapter", getPaymentAdapter().id], ["Status", getPaymentAdapter().isConfigured() ? "Configured" : "Not configured"]]} />
            <p className="mt-3 text-xs text-slate-500">No funds are moved by FleetSLA in this release. Consequences are recorded with the amounts from your agreed terms.</p>
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Members" description="Admins manage members and integrations. Reviewers have read-only access." />
        <Table>
          <thead>
            <tr>
              <Th>Wallet</Th>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Added</Th>
            </tr>
          </thead>
          <tbody>
            {org.memberships.map((m) => (
              <tr key={m.id}>
                <Td>
                  <Mono>{shortHash(m.user.walletAddress, 8, 6)}</Mono>
                </Td>
                <Td>{m.user.displayName ?? "—"}</Td>
                <Td>{humanize(m.role)}</Td>
                <Td>{fmtDate(m.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {admin ? (
          <CardBody className="border-t border-slate-100">
            <AddMember />
          </CardBody>
        ) : null}
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Vehicles" />
          {org.vehicles.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">No vehicles registered.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Registration</Th>
                  <Th>Label</Th>
                  <Th>Type</Th>
                </tr>
              </thead>
              <tbody>
                {org.vehicles.map((v) => (
                  <tr key={v.id}>
                    <Td className="font-medium">{v.registration}</Td>
                    <Td>{v.label ?? "—"}</Td>
                    <Td>{v.vehicleType ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {writer ? (
            <CardBody className="border-t border-slate-100">
              <AddVehicle />
            </CardBody>
          ) : null}
        </Card>
        <Card>
          <CardHeader title="Drivers" description="Private to your organization; never sent on-chain." />
          {org.drivers.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">No drivers registered.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Reference</Th>
                </tr>
              </thead>
              <tbody>
                {org.drivers.map((d) => (
                  <tr key={d.id}>
                    <Td className="font-medium">{d.name}</Td>
                    <Td>{d.reference ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {writer ? (
            <CardBody className="border-t border-slate-100">
              <AddDriver />
            </CardBody>
          ) : null}
        </Card>
      </div>
    </>
  );
}
