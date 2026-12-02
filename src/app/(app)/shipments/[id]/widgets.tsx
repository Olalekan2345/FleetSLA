"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Callout, Hint, Input, Label, Select, Textarea } from "@/components/ui";
import { ChainAction, prepareFrom } from "@/components/chain-action";
import { useWallet } from "@/components/wallet";
import { submitAppeal } from "@/lib/genlayer-browser";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import type { EvidenceType } from "@/generated/prisma/browser";

const TYPES = Object.keys(EVIDENCE_TYPE_LABELS) as EvidenceType[];

export function EvidenceUploader({ shipmentId, webAllowed }: { shipmentId: string; webAllowed: string[] }) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"file" | "csv" | "web" | "statement">("file");
  const [type, setType] = React.useState<EvidenceType>("EPOD");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const formRef = React.useRef<HTMLFormElement>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const fd = new FormData(e.currentTarget);
    fd.set("mode", mode);
    if (mode === "file" || mode === "statement") fd.set("type", type);
    for (const k of ["capturedAt", "deliveredAt", "pickedUpAt"]) {
      const v = fd.get(k);
      if (typeof v === "string" && v) fd.set(k, new Date(v).toISOString());
    }
    const res = await fetch(`/api/shipments/${shipmentId}/evidence`, { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ tone: "bad", text: data.error ?? "Upload failed" });
    setMsg({ tone: "ok", text: `Added ${data.evidence.length} evidence record(s). Register them on GenLayer to make them available for evaluation.` });
    formRef.current?.reset();
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["file", "Upload file"],
            ["csv", "Import telemetry CSV"],
            ["statement", "Written record"],
            ["web", "Public web source"],
          ] as const
        ).map(([m, l]) => (
          <Button key={m} type="button" size="sm" variant={mode === m ? "primary" : "secondary"} onClick={() => setMode(m)} disabled={m === "web" && webAllowed.length === 0}>
            {l}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {mode === "file" || mode === "statement" ? (
          <div>
            <Label htmlFor="ev-type">Evidence type</Label>
            <Select id="ev-type" value={type} onChange={(e) => setType(e.target.value as EvidenceType)}>
              {TYPES.filter((t) => t !== "WEB_SOURCE").map((t) => (
                <option key={t} value={t}>
                  {EVIDENCE_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>
        ) : null}
        {mode === "file" || mode === "csv" ? (
          <div>
            <Label>{mode === "csv" ? "CSV file (timestamp, temperature_c and/or lat, lng)" : "File (JPEG, PNG, WebP, PDF, CSV, JSON)"}</Label>
            <Input id="ev-file" type="file" name="file" required accept={mode === "csv" ? ".csv,text/csv" : "image/jpeg,image/png,image/webp,application/pdf,text/csv,application/json"} />
          </div>
        ) : null}
        {mode === "web" ? (
          <div className="md:col-span-2">
            <Label htmlFor="ev-url">URL</Label>
            <Input id="ev-url" name="url" required type="url" placeholder="https://…" />
            <Hint>Allowed domains for this SLA: {webAllowed.join(", ")}. GenLayer validators will fetch this page themselves at adjudication time.</Hint>
          </div>
        ) : null}
        {mode !== "csv" && mode !== "web" ? (
          <div>
            <Label htmlFor="ev-captured">Captured at</Label>
            <Input id="ev-captured" type="datetime-local" name="capturedAt" />
          </div>
        ) : null}
        {mode === "file" || mode === "statement" ? (
          <>
            {type === "DELIVERY_TIMESTAMP" || type === "EPOD" ? (
              <div>
                <Label htmlFor="ev-delivered">Delivered at (as recorded on the document)</Label>
                <Input id="ev-delivered" type="datetime-local" name="deliveredAt" />
              </div>
            ) : null}
            {type === "PICKUP_TIMESTAMP" ? (
              <div>
                <Label htmlFor="ev-picked">Picked up at</Label>
                <Input id="ev-picked" type="datetime-local" name="pickedUpAt" />
              </div>
            ) : null}
            {type === "EPOD" || type === "DELIVERY_TIMESTAMP" ? (
              <div>
                <Label htmlFor="ev-qty">Quantity delivered (if recorded)</Label>
                <Input id="ev-qty" name="quantity" inputMode="decimal" />
              </div>
            ) : null}
            {type === "SEAL_EVENT" ? (
              <div>
                <Label htmlFor="ev-seal">Seal state recorded</Label>
                <Select id="ev-seal" name="sealIntact" required defaultValue="">
                  <option value="" disabled>
                    Select…
                  </option>
                  <option value="true">Intact</option>
                  <option value="false">Broken / tampered</option>
                </Select>
              </div>
            ) : null}
          </>
        ) : null}
        <div className="md:col-span-2">
          <Label htmlFor="ev-summary">{mode === "statement" ? "Statement" : "Summary for adjudication"}</Label>
          <Textarea id="ev-summary" name="summary" maxLength={1500} required={mode === "statement" || mode === "web"} placeholder="Factual description of what this evidence shows. Validators read this text as data; do not include personal data." />
          <Hint>Up to 1,500 characters. Recorded on-chain with the evidence hash unless the evidence is classified private.</Hint>
        </div>
        <div>
          <Label htmlFor="ev-class">Privacy classification</Label>
          <Select id="ev-class" name="classification" defaultValue="">
            <option value="">Default for this evidence type</option>
            <option value="HASH_ONLY">Hash only — summary + hash on-chain, file private</option>
            <option value="PUBLIC">Public — URI may be fetched by validators</option>
            <option value="PRIVATE_OFFCHAIN">Private — only the hash goes on-chain</option>
          </Select>
        </div>
      </div>
      {msg ? <Callout tone={msg.tone}>{msg.text}</Callout> : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Uploading…" : "Add evidence"}
      </Button>
    </form>
  );
}

export function DeliveryForm({ shipmentId, podOptions }: { shipmentId: string; podOptions: { id: string; label: string }[] }) {
  const [deliveredAt, setDeliveredAt] = React.useState("");
  const [pod, setPod] = React.useState("");
  const qs = () => {
    const p = new URLSearchParams({ method: "submit_delivery" });
    if (deliveredAt) p.set("deliveredAt", new Date(deliveredAt).toISOString());
    if (pod) p.set("podEvidenceId", pod);
    return `/api/shipments/${shipmentId}/chain?${p}`;
  };
  return (
    <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-3">
      <div>
        <Label htmlFor="dl-at">Delivered at</Label>
        <Input id="dl-at" type="datetime-local" value={deliveredAt} onChange={(e) => setDeliveredAt(e.target.value)} />
        <Hint>Leave empty to use the current time.</Hint>
      </div>
      <div>
        <Label htmlFor="dl-pod">Proof of delivery</Label>
        <Select id="dl-pod" value={pod} onChange={(e) => setPod(e.target.value)}>
          <option value="">None attached</option>
          {podOptions.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        <Hint>Only ePODs already registered on-chain can be attached.</Hint>
      </div>
      <ChainAction label="Submit delivery" prepare={() => prepareFrom(qs())()} />
    </div>
  );
}

export function DisputeForm({ shipmentId }: { shipmentId: string }) {
  const [statement, setStatement] = React.useState("");
  const [refs, setRefs] = React.useState("");
  const key = React.useMemo(() => `dsp-${crypto.randomUUID().replace(/-/g, "")}`, []);
  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor="dsp-st">Dispute statement</Label>
        <Textarea id="dsp-st" rows={4} value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Explain which decision you challenge and why, referring to evidence ids." />
        <Hint>The statement stays private in FleetSLA; only its hash is recorded on-chain.</Hint>
      </div>
      <div>
        <Label htmlFor="dsp-refs">References (one per line)</Label>
        <Textarea id="dsp-refs" rows={2} value={refs} onChange={(e) => setRefs(e.target.value)} />
      </div>
      <ChainAction
        label="Open dispute"
        variant="danger"
        disabled={statement.trim().length < 20}
        confirmText="Opening a dispute marks this shipment as disputed for both parties. Continue?"
        prepare={() =>
          prepareFrom(`/api/shipments/${shipmentId}/disputes`, {
            method: "POST",
            headers: { "content-type": "application/json", "idempotency-key": key },
            body: JSON.stringify({ statement, references: refs.split("\n").map((r) => r.trim()).filter(Boolean) }),
          })()
        }
      />
    </div>
  );
}

export function ResolutionForm({ disputeId }: { disputeId: string }) {
  const [outcome, setOutcome] = React.useState("PARTIAL_BREACH");
  const [terms, setTerms] = React.useState("");
  return (
    <div className="space-y-3">
      <Callout tone="info">The outcome changes only when both parties sign an identical resolution (same outcome and same terms text).</Callout>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <Label>Agreed outcome</Label>
          <Select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            <option value="PASS">Pass</option>
            <option value="PARTIAL_BREACH">Partial breach</option>
            <option value="BREACH">Breach</option>
            <option value="INSUFFICIENT_EVIDENCE">Insufficient evidence</option>
          </Select>
        </div>
        <div className="md:col-span-2">
          <Label>Settlement terms (must match the counterparty&apos;s text exactly)</Label>
          <Textarea rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} />
        </div>
      </div>
      <ChainAction
        label="Sign resolution proposal"
        disabled={terms.trim().length < 10}
        prepare={() => prepareFrom(`/api/disputes/${disputeId}/resolution`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ outcome, terms }) })()}
      />
    </div>
  );
}

export function AppealButton({ adjudicationId, txHash }: { adjudicationId: string; txHash: `0x${string}` }) {
  const router = useRouter();
  const { address, connect } = useWallet();
  const [state, setState] = React.useState<"idle" | "busy" | "done" | "error">("idle");
  const [err, setErr] = React.useState<string | null>(null);
  async function run() {
    if (!window.confirm("Appeal asks a larger validator committee to re-evaluate this decision. It requires an appeal bond paid from your wallet. Continue?")) return;
    setState("busy");
    setErr(null);
    try {
      const account = address ?? (await connect());
      if (!account) throw new Error("Connect your wallet");
      const appealTx = await submitAppeal(account, txHash);
      const res = await fetch(`/api/adjudications/${adjudicationId}/appeal`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ appealTxHash: appealTx }) });
      if (!res.ok) throw new Error((await res.json()).error ?? "Could not record appeal");
      setState("done");
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setState("error");
    }
  }
  return (
    <div>
      <Button variant="secondary" onClick={run} disabled={state === "busy" || state === "done"}>
        {state === "busy" ? "Submitting appeal…" : state === "done" ? "Appeal submitted" : "Appeal decision (GenLayer protocol)"}
      </Button>
      {err ? <p className="mt-1 text-xs text-bad-600">{err}</p> : null}
    </div>
  );
}
