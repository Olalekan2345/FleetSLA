"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, Callout, Card, CardBody, Input, Label, Select, Hint } from "@/components/ui";
import { cn, shortHash } from "@/lib/utils";

interface Props {
  wallet: string;
  org: { id: string; name: string; kind: string } | null;
  storage: { provider: string; configured: boolean; detail: string };
  network: { label: string; contractConfigured: boolean };
}

function Step({ n, title, done, active, children }: { n: number; title: string; done: boolean; active: boolean; children?: React.ReactNode }) {
  return (
    <Card className={cn("mt-4", !active && !done && "opacity-60")}>
      <CardBody>
        <div className="flex items-center gap-3">
          <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold", done ? "bg-ok-600 text-white" : active ? "bg-navy-800 text-white" : "bg-slate-200 text-slate-600")}>
            {done ? <Check className="h-4 w-4" /> : n}
          </span>
          <h2 className="font-semibold text-slate-900">{title}</h2>
        </div>
        {active || done ? <div className="mt-3 pl-10">{children}</div> : null}
      </CardBody>
    </Card>
  );
}

export function OnboardingFlow({ wallet, org, storage, network }: Props) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState("SHIPPER");
  const [displayName, setDisplayName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [telemetryAck, setTelemetryAck] = React.useState(false);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/orgs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, kind, displayName: displayName || undefined }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not create organization");
    router.refresh();
  }

  async function finish() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/orgs/onboarding", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acknowledgeStorage: true }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Could not complete setup");
    router.replace("/slas/new");
    router.refresh();
  }

  return (
    <div className="mt-6">
      <Step n={1} title="Connect wallet" done active>
        <p className="text-sm text-slate-600">
          Signed in as <span className="font-mono">{shortHash(wallet, 8, 6)}</span>. This address identifies you on-chain as a shipper or carrier.
        </p>
      </Step>

      <Step n={2} title="Create organization and choose role" done={!!org} active={!org}>
        {org ? (
          <p className="text-sm text-slate-600">
            {org.name} · {org.kind.replace(/_/g, " ").toLowerCase()}
          </p>
        ) : (
          <form onSubmit={createOrg} className="space-y-4">
            <div>
              <Label htmlFor="org">Organization name</Label>
              <Input id="org" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="kind">Your organization&apos;s role in agreements</Label>
              <Select id="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="SHIPPER">Shipper — defines SLAs and required outcomes</option>
                <option value="CARRIER">Carrier / fleet operator — accepts SLAs and performs shipments</option>
                <option value="SHIPPER_AND_CARRIER">Both</option>
              </Select>
              <Hint>You become the organization&apos;s administrator. Add operations managers, fleet operators and reviewers in Settings.</Hint>
            </div>
            <div>
              <Label htmlFor="dn">Your name (optional, private)</Label>
              <Input id="dn" maxLength={120} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <Button type="submit" disabled={busy}>
              Create organization
            </Button>
          </form>
        )}
      </Step>

      <Step n={3} title="Evidence storage" done={false} active={!!org}>
        <p className="text-sm text-slate-600">
          Original evidence files are stored off-chain. Only their SHA-256 hash, a short summary you write, and (for public web sources) a URL are written to GenLayer.
        </p>
        <div className="mt-3">
          <Callout tone={storage.configured ? "ok" : "bad"} title={storage.provider}>
            {storage.configured ? `Configured: ${storage.detail}` : `Not configured: ${storage.detail}. Set EVIDENCE_STORAGE and S3_* variables (see docs/DEPLOYMENT.md).`}
          </Callout>
        </div>
      </Step>

      <Step n={4} title="Telemetry connection (optional)" done={telemetryAck} active={!!org}>
        <p className="text-sm text-slate-600">
          You can import CSV exports, upload files, connect a REST telemetry endpoint, or receive signed webhooks. Configure these any time under Integrations.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={telemetryAck} onChange={(e) => setTelemetryAck(e.target.checked)} /> I&apos;ll connect telemetry later
        </label>
      </Step>

      <Step n={5} title="Create your first SLA" done={false} active={!!org}>
        {!network.contractConfigured ? (
          <Callout tone="warn">GENLAYER_CONTRACT_ADDRESS is not configured — agreements can be drafted but not proposed on {network.label}.</Callout>
        ) : (
          <p className="text-sm text-slate-600">Agreements are recorded on {network.label}.</p>
        )}
        <Button className="mt-3" onClick={finish} disabled={busy || !org || !storage.configured}>
          Finish setup and create an SLA
        </Button>
      </Step>
      {error ? <p className="mt-4 text-sm text-bad-600">{error}</p> : null}
    </div>
  );
}
