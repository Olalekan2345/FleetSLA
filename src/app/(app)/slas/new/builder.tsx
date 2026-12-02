"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Button, Callout, Card, CardBody, CardHeader, FieldError, Hint, Input, Label, Select, Textarea, Badge } from "@/components/ui";
import { METRICS, OPERATOR_LABELS, type Operator } from "@/lib/engine/metrics";
import { EVIDENCE_TYPE_LABELS } from "@/lib/evidence/types";
import type { EvidenceType } from "@/generated/prisma/browser";

const EVIDENCE_OPTIONS = Object.keys(EVIDENCE_TYPE_LABELS) as EvidenceType[];

interface ConditionForm {
  title: string;
  description: string;
  conditionType: "DETERMINISTIC" | "JUDGMENT";
  severity: "CRITICAL" | "MAJOR" | "MINOR";
  consequence: string;
  consequenceAmount: string;
  consequenceCurrency: string;
  evidenceRequirements: EvidenceType[];
  metric: string;
  operator: string;
  thresholdA: string;
  thresholdB: string;
  maxGapMinutes: string;
  clause: string;
  allowedDomains: string;
  clauseApproved: boolean;
}

interface FormValues {
  name: string;
  description: string;
  carrierWallet: string;
  effectiveFrom: string;
  effectiveTo: string;
  cargoRequirements: string;
  origin: string;
  destination: string;
  destinationLat: string;
  destinationLng: string;
  destinationRadiusM: string;
  approvedRoute: string;
  corridorWidthM: string;
  deliveryWindowStart: string;
  deliveryWindowEnd: string;
  evidenceWindowHours: string;
  disputeWindowHours: string;
  breachSeverities: string[];
  insufficientPolicy: string;
  publishAmountsOnChain: boolean;
  notes: string;
  conditions: ConditionForm[];
}

const blankCondition = (type: "DETERMINISTIC" | "JUDGMENT"): ConditionForm => ({
  title: "",
  description: "",
  conditionType: type,
  severity: "MAJOR",
  consequence: "FLAG_FOR_REVIEW",
  consequenceAmount: "",
  consequenceCurrency: "",
  evidenceRequirements: [],
  metric: "",
  operator: "",
  thresholdA: "",
  thresholdB: "",
  maxGapMinutes: "",
  clause: "",
  allowedDomains: "",
  clauseApproved: false,
});

const num = (v: string) => (v.trim() === "" ? null : Number(v));
const iso = (v: string) => (v ? new Date(v).toISOString() : null);

function looksCalculable(clause: string): boolean {
  return /(\d+(\.\d+)?\s*(°|deg|c\b|celsius|km|kg|minutes?|hours?|%))|\b(no later than|before \d|at most|at least|between \d)/i.test(clause);
}

function parseRoute(text: string) {
  const pts = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(/[,\s]+/).map(Number));
  if (pts.some((p) => p.length !== 2 || p.some((n) => !Number.isFinite(n)))) throw new Error("Approved route: one 'lat, lng' pair per line");
  return pts.map(([lat, lng]) => ({ lat, lng }));
}

export function SlaBuilder() {
  const router = useRouter();
  const [serverErrors, setServerErrors] = React.useState<{ path: string; message: string }[]>([]);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const idemKey = React.useMemo(() => `sla-${crypto.randomUUID().replace(/-/g, "")}`, []);
  const { register, control, handleSubmit, formState } = useForm<FormValues>({
    defaultValues: {
      name: "",
      description: "",
      carrierWallet: "",
      effectiveFrom: "",
      effectiveTo: "",
      cargoRequirements: "",
      origin: "",
      destination: "",
      destinationLat: "",
      destinationLng: "",
      destinationRadiusM: "",
      approvedRoute: "",
      corridorWidthM: "",
      deliveryWindowStart: "",
      deliveryWindowEnd: "",
      evidenceWindowHours: "24",
      disputeWindowHours: "72",
      breachSeverities: ["CRITICAL"],
      insufficientPolicy: "INSUFFICIENT_EVIDENCE",
      publishAmountsOnChain: false,
      notes: "",
      conditions: [],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "conditions" });
  const err = (path: string) => serverErrors.find((e) => e.path === path)?.message;

  async function onSubmit(v: FormValues) {
    setServerErrors([]);
    setSubmitError(null);
    let approvedRoute = null;
    try {
      approvedRoute = v.approvedRoute.trim() ? parseRoute(v.approvedRoute) : null;
    } catch (e) {
      return setSubmitError((e as Error).message);
    }
    const payload = {
      name: v.name,
      description: v.description,
      carrierWallet: v.carrierWallet,
      effectiveFrom: iso(v.effectiveFrom),
      effectiveTo: iso(v.effectiveTo),
      cargoRequirements: v.cargoRequirements,
      origin: v.origin,
      destination: v.destination,
      destinationLat: num(v.destinationLat),
      destinationLng: num(v.destinationLng),
      destinationRadiusM: num(v.destinationRadiusM),
      approvedRoute,
      corridorWidthM: num(v.corridorWidthM),
      deliveryWindowStart: iso(v.deliveryWindowStart),
      deliveryWindowEnd: iso(v.deliveryWindowEnd),
      evidenceWindowHours: Number(v.evidenceWindowHours),
      disputeWindowHours: Number(v.disputeWindowHours),
      breachSeverities: v.breachSeverities,
      insufficientPolicy: v.insufficientPolicy,
      publishAmountsOnChain: v.publishAmountsOnChain,
      notes: v.notes,
      conditions: v.conditions.map((c) => {
        const m = METRICS[c.metric];
        const toThreshold = (x: string) => (m?.unit === "timestamp" && x ? new Date(x).toISOString() : x);
        return {
          title: c.title,
          description: c.description,
          conditionType: c.conditionType,
          severity: c.severity,
          consequence: c.consequence,
          consequenceAmount: c.consequenceAmount,
          consequenceCurrency: c.consequenceCurrency,
          evidenceRequirements: c.evidenceRequirements ?? [],
          ...(c.conditionType === "DETERMINISTIC"
            ? { metric: c.metric || undefined, operator: (c.operator || undefined) as Operator | undefined, thresholdA: toThreshold(c.thresholdA), thresholdB: toThreshold(c.thresholdB), maxGapMinutes: c.maxGapMinutes ? Number(c.maxGapMinutes) : null }
            : {
                clause: c.clause,
                allowedDomains: c.allowedDomains
                  .split(/[,\s]+/)
                  .map((d) => d.trim())
                  .filter(Boolean),
                clauseApproved: c.clauseApproved,
              }),
        };
      }),
    };
    const res = await fetch("/api/slas", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": idemKey }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (!res.ok) {
      if (data.issues) setServerErrors(data.issues);
      setSubmitError(data.error ?? "Could not save the SLA");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    router.push(`/slas/${data.id}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {submitError ? (
        <Callout tone="bad" title={submitError}>
          {serverErrors.length ? (
            <ul className="list-disc pl-5">
              {serverErrors.map((e, i) => (
                <li key={i}>
                  <span className="font-mono text-xs">{e.path || "form"}</span>: {e.message}
                </li>
              ))}
            </ul>
          ) : null}
        </Callout>
      ) : null}

      <Card>
        <CardHeader title="Agreement" description="Parties and service period" />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label htmlFor="name">SLA name</Label>
            <Input id="name" required {...register("name")} placeholder="e.g. Reno DC → Sacramento cold-chain, Q1" />
            <FieldError message={err("name")} />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" {...register("description")} />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="carrier">Carrier wallet address</Label>
            <Input id="carrier" required {...register("carrierWallet")} placeholder="0x…" className="font-mono" />
            <Hint>The carrier signs in with this wallet to review and accept the terms. The shipper is your signed-in wallet.</Hint>
            <FieldError message={err("carrierWallet")} />
          </div>
          <div>
            <Label htmlFor="ef">Service period start</Label>
            <Input id="ef" type="date" {...register("effectiveFrom")} />
          </div>
          <div>
            <Label htmlFor="et">Service period end</Label>
            <Input id="et" type="date" {...register("effectiveTo")} />
            <FieldError message={err("effectiveTo")} />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="cargo">Cargo requirements</Label>
            <Textarea id="cargo" {...register("cargoRequirements")} placeholder="Handling, packaging, temperature class, hazardous goods classification…" />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Route and delivery" description="Used by geofence and route-corridor conditions" />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label htmlFor="origin">Origin</Label>
            <Input id="origin" {...register("origin")} />
          </div>
          <div>
            <Label htmlFor="dest">Destination</Label>
            <Input id="dest" {...register("destination")} />
          </div>
          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            <div>
              <Label htmlFor="dlat">Destination latitude</Label>
              <Input id="dlat" inputMode="decimal" {...register("destinationLat")} />
              <FieldError message={err("destinationLat")} />
            </div>
            <div>
              <Label htmlFor="dlng">Destination longitude</Label>
              <Input id="dlng" inputMode="decimal" {...register("destinationLng")} />
            </div>
            <div>
              <Label htmlFor="drad">Geofence radius (m)</Label>
              <Input id="drad" inputMode="numeric" {...register("destinationRadiusM")} />
            </div>
          </div>
          <div>
            <Label htmlFor="dws">Delivery window start</Label>
            <Input id="dws" type="datetime-local" {...register("deliveryWindowStart")} />
          </div>
          <div>
            <Label htmlFor="dwe">Delivery window end</Label>
            <Input id="dwe" type="datetime-local" {...register("deliveryWindowEnd")} />
            <FieldError message={err("deliveryWindowEnd")} />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="route">Approved route waypoints</Label>
            <Textarea id="route" className="font-mono" {...register("approvedRoute")} placeholder={"39.5296, -119.8138\n39.3279, -120.1833\n38.5816, -121.4944"} />
            <Hint>One &quot;lat, lng&quot; per line. Optional — required only for route-corridor conditions.</Hint>
            <FieldError message={err("approvedRoute")} />
          </div>
          <div>
            <Label htmlFor="cw">Corridor half-width (m)</Label>
            <Input id="cw" inputMode="numeric" {...register("corridorWidthM")} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Conditions"
          description="Deterministic conditions are calculated from evidence. Judgment conditions are decided by GenLayer validators that must independently agree."
          actions={
            <>
              <Button type="button" variant="secondary" size="sm" onClick={() => append(blankCondition("DETERMINISTIC"))}>
                <Plus className="h-4 w-4" /> Measurable condition
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => append(blankCondition("JUDGMENT"))}>
                <Plus className="h-4 w-4" /> Judgment clause
              </Button>
            </>
          }
        />
        <CardBody className="space-y-5">
          {fields.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Add at least one condition.</p> : null}
          {fields.map((f, i) => (
            <ConditionEditor key={f.id} index={i} control={control} register={register} onRemove={() => remove(i)} err={err} />
          ))}
          <FieldError message={err("conditions")} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Decision policy, consequences and dispute period" description="The overall result is computed by these rules — never invented by an LLM." />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label>A breach of these severities makes the whole shipment a BREACH</Label>
            <div className="mt-2 flex gap-4 text-sm">
              {(["CRITICAL", "MAJOR", "MINOR"] as const).map((s) => (
                <label key={s} className="flex items-center gap-2">
                  <input type="checkbox" value={s} {...register("breachSeverities")} /> {s.toLowerCase()}
                </label>
              ))}
            </div>
            <Hint>Breaches of other severities produce PARTIAL BREACH.</Hint>
            <FieldError message={err("breachSeverities")} />
          </div>
          <div>
            <Label htmlFor="ip">When evidence is insufficient</Label>
            <Select id="ip" {...register("insufficientPolicy")}>
              <option value="INSUFFICIENT_EVIDENCE">Report INSUFFICIENT EVIDENCE (no pass/fail forced)</option>
              <option value="TREAT_AS_BREACH">Treat as breach (carrier bears the burden of proof)</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="ew">Evidence window after delivery (hours)</Label>
            <Input id="ew" type="number" min={0} max={2160} {...register("evidenceWindowHours")} />
            <Hint>Either party may lock evidence once this window passes, even if the other has not sealed.</Hint>
          </div>
          <div>
            <Label htmlFor="dw">Dispute period after finalization (hours)</Label>
            <Input id="dw" type="number" min={0} max={4320} {...register("disputeWindowHours")} />
          </div>
          <div className="md:col-span-2">
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-1" {...register("publishAmountsOnChain")} />
              <span>
                Publish consequence amounts on-chain. <span className="text-slate-500">Off by default: amounts are commercially sensitive. They are always covered by the terms hash both parties sign.</span>
              </span>
            </label>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" {...register("notes")} />
          </div>
        </CardBody>
      </Card>

      <Callout tone="info" title="What goes on-chain">
        The terms hash, both wallet addresses, condition titles, rules and judgment clauses are recorded on GenLayer and are publicly readable. Descriptions, cargo
        details, route, notes and (unless you opt in) amounts stay in FleetSLA and are only committed to by hash.
      </Callout>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={formState.isSubmitting || fields.length === 0}>
          {formState.isSubmitting ? "Saving…" : "Save draft"}
        </Button>
      </div>
    </form>
  );
}

function ConditionEditor({ index, control, register, onRemove, err }: { index: number; control: Control<FormValues>; register: UseFormRegister<FormValues>; onRemove: () => void; err: (p: string) => string | undefined }) {
  const c = useWatch({ control, name: `conditions.${index}` });
  const p = `conditions.${index}` as const;
  const metric = c?.metric ? METRICS[c.metric] : undefined;
  const isJudgment = c?.conditionType === "JUDGMENT";
  const unitLabel = metric ? { timestamp: "", celsius: "°C", metres: "m", minutes: "min", count: "", boolean: "", units: "units" }[metric.unit] : "";
  const inputType = metric?.unit === "timestamp" ? "datetime-local" : "text";
  return (
    <div className="rounded-lg border border-slate-200 p-4" data-condition-index={index}>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-800">Condition {index + 1}</span>
          <Badge tone={isJudgment ? "info" : "navy"}>{isJudgment ? "Judgment" : "Deterministic"}</Badge>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label="Remove condition">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <input type="hidden" {...register(`${p}.conditionType`)} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
        <div className="md:col-span-4">
          <Label htmlFor={`${p}.title`}>Title</Label>
          <Input id={`${p}.title`} {...register(`${p}.title`)} placeholder={isJudgment ? "Route deviations justified" : "Cargo temperature within range"} />
          <FieldError message={err(`${p}.title`)} />
        </div>
        <div className="md:col-span-2">
          <Label htmlFor={`${p}.severity`}>Severity</Label>
          <Select id={`${p}.severity`} {...register(`${p}.severity`)}>
            <option value="CRITICAL">Critical</option>
            <option value="MAJOR">Major</option>
            <option value="MINOR">Minor</option>
          </Select>
        </div>
        <div className="md:col-span-6">
          <Label htmlFor={`${p}.description`}>Description (private)</Label>
          <Input id={`${p}.description`} {...register(`${p}.description`)} />
        </div>

        {!isJudgment ? (
          <>
            <div className="md:col-span-3">
              <Label htmlFor={`${p}.metric`}>Metric</Label>
              <Select id={`${p}.metric`} {...register(`${p}.metric`)}>
                <option value="">Select what is measured…</option>
                {Object.values(METRICS).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
              {metric ? <Hint>{metric.description}</Hint> : null}
              <FieldError message={err(`${p}.metric`)} />
            </div>
            <div className="md:col-span-3">
              <Label htmlFor={`${p}.operator`}>Rule</Label>
              <Select id={`${p}.operator`} {...register(`${p}.operator`)} disabled={!metric}>
                <option value="">Select operator…</option>
                {(metric?.operators ?? []).map((o) => (
                  <option key={o} value={o}>
                    {OPERATOR_LABELS[o]}
                  </option>
                ))}
              </Select>
              <FieldError message={err(`${p}.operator`)} />
            </div>
            {c?.operator && c.operator !== "boolean_true" ? (
              <div className="md:col-span-3">
                <Label htmlFor={`${p}.thresholdA`}>
                  {c.operator === "between" ? "Lower bound" : "Threshold"} {unitLabel ? `(${unitLabel})` : ""}
                </Label>
                <Input id={`${p}.thresholdA`} type={inputType} {...register(`${p}.thresholdA`)} />
                <FieldError message={err(`${p}.thresholdA`)} />
              </div>
            ) : null}
            {c?.operator === "between" ? (
              <div className="md:col-span-3">
                <Label htmlFor={`${p}.thresholdB`}>Upper bound {unitLabel ? `(${unitLabel})` : ""}</Label>
                <Input id={`${p}.thresholdB`} type={inputType} {...register(`${p}.thresholdB`)} />
                <FieldError message={err(`${p}.thresholdB`)} />
              </div>
            ) : null}
            {metric?.supportsGapRule ? (
              <div className="md:col-span-3">
                <Label htmlFor={`${p}.maxGapMinutes`}>Maximum gap between readings (minutes)</Label>
                <Input id={`${p}.maxGapMinutes`} type="number" min={1} {...register(`${p}.maxGapMinutes`)} />
                <Hint>Larger gaps make the result INSUFFICIENT EVIDENCE instead of a pass.</Hint>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <div className="md:col-span-6">
              <Label htmlFor={`${p}.clause`}>Clause (natural language, adjudicated by GenLayer)</Label>
              <Textarea id={`${p}.clause`} rows={3} {...register(`${p}.clause`)} placeholder="Delivery is considered compliant if delay was caused solely by a documented road closure that could not reasonably have been avoided." />
              {c?.clause && looksCalculable(c.clause) ? (
                <p className="mt-1 text-xs text-warn-700">This clause contains measurable thresholds. If it can be calculated, model it as a measurable condition instead — validators should only judge what requires interpretation.</p>
              ) : null}
              <FieldError message={err(`${p}.clause`)} />
            </div>
            <div className="md:col-span-6">
              <Label htmlFor={`${p}.allowedDomains`}>Allowed web source domains</Label>
              <Input id={`${p}.allowedDomains`} {...register(`${p}.allowedDomains`)} placeholder="511.nv.gov, weather.gov" className="font-mono" />
              <Hint>Validators only fetch web evidence from these authoritative domains (and their subdomains). Leave empty if no web sources apply.</Hint>
              <FieldError message={err(`${p}.allowedDomains`)} />
            </div>
          </>
        )}

        <div className="md:col-span-6">
          <Label>Evidence required</Label>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2">
            {EVIDENCE_OPTIONS.map((t) => (
              <label key={t} className="flex items-center gap-1.5 text-xs text-slate-700">
                <input type="checkbox" value={t} {...register(`${p}.evidenceRequirements`)} /> {EVIDENCE_TYPE_LABELS[t]}
              </label>
            ))}
          </div>
        </div>

        <div className="md:col-span-2">
          <Label htmlFor={`${p}.consequence`}>Consequence if breached</Label>
          <Select id={`${p}.consequence`} {...register(`${p}.consequence`)}>
            <option value="NO_ACTION">No action</option>
            <option value="FLAG_FOR_REVIEW">Flag for review</option>
            <option value="SERVICE_CREDIT">Service credit</option>
            <option value="PENALTY">Penalty</option>
            <option value="PAYMENT_HOLD">Payment hold</option>
            <option value="PARTIAL_RELEASE">Partial release</option>
            <option value="PAYMENT_RELEASE">Payment release</option>
          </Select>
        </div>
        <div className="md:col-span-2">
          <Label htmlFor={`${p}.consequenceAmount`}>Amount (from your agreed terms)</Label>
          <Input id={`${p}.consequenceAmount`} inputMode="decimal" {...register(`${p}.consequenceAmount`)} />
          <FieldError message={err(`${p}.consequenceAmount`)} />
        </div>
        <div className="md:col-span-2">
          <Label htmlFor={`${p}.consequenceCurrency`}>Currency / asset</Label>
          <Input id={`${p}.consequenceCurrency`} {...register(`${p}.consequenceCurrency`)} placeholder="USD" />
        </div>

        {isJudgment ? (
          <div className="md:col-span-6 rounded-md border border-blue-200 bg-info-50 p-3 text-sm text-slate-700">
            <div className="font-semibold text-info-700">Review before saving</div>
            <div className="mt-1">
              <span className="font-medium">Condition type:</span> Judgment (GenLayer adjudication)
            </div>
            <div>
              <span className="font-medium">Evidence required:</span>{" "}
              {c?.evidenceRequirements?.length ? c.evidenceRequirements.map((t) => EVIDENCE_TYPE_LABELS[t]).join(", ") : <span className="text-warn-700">none selected</span>}
            </div>
            <div>
              <span className="font-medium">Allowed web sources:</span> {c?.allowedDomains?.trim() || "none"}
            </div>
            <div>
              <span className="font-medium">Possible outcomes:</span> Compliant · Breach · Insufficient evidence
            </div>
            <label className="mt-2 flex items-center gap-2 font-medium">
              <input type="checkbox" {...register(`${p}.clauseApproved`)} /> I approve this clause for adjudication
            </label>
            <FieldError message={err(`${p}.clauseApproved`)} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
