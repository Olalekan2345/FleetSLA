import Link from "next/link";
import { FileText } from "lucide-react";
import { requireAuth } from "@/lib/auth/context";
import { listSlas, orgNames } from "@/lib/services/slas";
import { ButtonLink, Card, EmptyState, Mono, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { fmtDate, shortHash } from "@/lib/utils";

export const metadata = { title: "SLAs" };

export default async function SlaListPage() {
  const ctx = await requireAuth();
  const slas = await listSlas(ctx);
  const names = await orgNames(slas.flatMap((s) => [s.shipperOrgId, s.carrierOrgId]));
  return (
    <>
      <PageHeader title="Service level agreements" description="Agreements define measurable obligations and how disputed conditions are decided." actions={<ButtonLink href="/slas/new">Create SLA</ButtonLink>} />
      <Card>
        {slas.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No SLAs yet."
            description="Create an SLA to define measurable transport obligations and GenLayer-backed adjudication rules."
            action={<ButtonLink href="/slas/new">Create SLA</ButtonLink>}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>SLA</Th>
                <Th>Shipper</Th>
                <Th>Carrier</Th>
                <Th>Status</Th>
                <Th>Effective period</Th>
                <Th className="text-right">Conditions</Th>
                <Th>Updated</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {slas.map((s) => {
                const invited = s.status === "PROPOSED" && s.carrierWallet === ctx.wallet && !s.carrierOrgId;
                return (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/slas/${s.id}`} className="font-medium text-navy-700 hover:underline">
                        {s.name}
                      </Link>
                      <div className="mt-0.5">
                        <Mono className="text-slate-400">{s.id}</Mono>
                      </div>
                    </Td>
                    <Td>{names.get(s.shipperOrgId) ?? <Mono>{shortHash(s.shipperWallet)}</Mono>}</Td>
                    <Td>{s.carrierOrgId ? names.get(s.carrierOrgId) : <Mono>{shortHash(s.carrierWallet)}</Mono>}</Td>
                    <Td>
                      <StatusBadge status={s.status} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      {s.effectiveFrom || s.effectiveTo ? `${fmtDate(s.effectiveFrom, false)} – ${fmtDate(s.effectiveTo, false)}` : "Open-ended"}
                    </Td>
                    <Td className="tabular text-right">{s._count.conditions}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(s.updatedAt)}</Td>
                    <Td className="text-right">
                      <ButtonLink href={`/slas/${s.id}`} variant={invited ? "primary" : "secondary"} size="sm">
                        {invited ? "Review & accept" : "Open"}
                      </ButtonLink>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
