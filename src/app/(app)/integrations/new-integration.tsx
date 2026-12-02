"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Hint, Input, Label, Select } from "@/components/ui";

export function NewIntegration() {
  const router = useRouter();
  const [kind, setKind] = React.useState<"rest_telemetry" | "webhook">("webhook");
  const [name, setName] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [token, setToken] = React.useState("");
  const [secret, setSecret] = React.useState<{ id: string; secret: string } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const body = kind === "webhook" ? { kind, name } : { kind, name, url, bearerToken: token };
    const res = await fetch("/api/integrations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "Could not create");
    if (data.webhookSecret) setSecret({ id: data.id, secret: data.webhookSecret });
    setName("");
    setUrl("");
    setToken("");
    router.refresh();
  }
  return (
    <div className="space-y-4">
      {secret ? (
        <Callout tone="warn" title="Copy this signing secret now — it will not be shown again">
          <code className="break-all font-mono text-xs">{secret.secret}</code>
          <p className="mt-2 text-xs">
            Sign each request: <code className="font-mono">hex(HMAC_SHA256(secret, `${"{timestamp}"}.${"{body}"}`))</code> and send headers <code className="font-mono">X-FleetSLA-Timestamp</code>,{" "}
            <code className="font-mono">X-FleetSLA-Signature: v1=…</code>, <code className="font-mono">X-FleetSLA-Delivery</code>.
          </p>
        </Callout>
      ) : null}
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <Label>Type</Label>
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="webhook">Signed webhook (push)</option>
            <option value="rest_telemetry">REST telemetry endpoint (pull)</option>
          </Select>
        </div>
        <div>
          <Label>Name</Label>
          <Input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {kind === "rest_telemetry" ? (
          <>
            <div>
              <Label>HTTPS endpoint</Label>
              <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://telemetry.example.com/v1/readings" />
              <Hint>Public hosts only. Private, loopback and link-local addresses are refused.</Hint>
            </div>
            <div>
              <Label>Bearer token (optional)</Label>
              <Input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
              <Hint>Encrypted at rest (AES-256-GCM). Never sent on-chain.</Hint>
            </div>
          </>
        ) : null}
        {error ? (
          <div className="md:col-span-2">
            <Callout tone="bad">{error}</Callout>
          </div>
        ) : null}
        <div className="md:col-span-2">
          <Button type="submit">Add connection</Button>
        </div>
      </form>
    </div>
  );
}
