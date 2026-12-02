/**
 * Deterministic SLA engine.
 *
 * measure()  — computes an aggregate measurement (low/high/sampleCount) for a
 *              DETERMINISTIC condition from evidence registered on-chain.
 * evaluateRule() — exact TypeScript mirror of the contract's evaluate_rule().
 *              Used for previews only: the authoritative comparison happens in
 *              the Intelligent Contract when the measurement is recorded.
 *
 * No LLM is involved anywhere in this file.
 */
import { hashCanonical } from "@/lib/hashing";
import { distanceToPolylineMetres, haversineMetres, type LatLng } from "./geo";
import { METRICS, type Operator } from "./metrics";

export type ConditionOutcome = "COMPLIANT" | "BREACH" | "INSUFFICIENT_EVIDENCE";

export interface EngineEvidence {
  evidenceKey: string;
  type: string;
  contentHash: string;
  capturedAt: Date | null;
  metadata: Record<string, unknown> | null;
  registeredOnChain: boolean;
}

export interface EngineReading {
  evidenceKey: string;
  kind: "TEMPERATURE" | "GPS";
  recordedAt: Date;
  temperature?: number | null;
  lat?: number | null;
  lng?: number | null;
}

export interface EngineCondition {
  conditionKey: string;
  metric: string;
  operator: Operator;
  thresholdA: string;
  thresholdB: string;
  maxGapMinutes?: number | null;
}

export interface EngineContext {
  startedAt: Date | null;
  deliveredAt: Date | null;
  destination: LatLng | null;
  approvedRoute: LatLng[] | null;
}

export interface Measurement {
  conditionKey: string;
  metric: string;
  observedLow: string;
  observedHigh: string;
  sampleCount: number;
  sourceEvidenceKeys: string[];
  inputHash: string;
  notes: string[];
}

function metaTime(e: EngineEvidence, ...keys: string[]): Date | null {
  for (const k of keys) {
    const v = e.metadata?.[k];
    if (typeof v === "string" || typeof v === "number") {
      const d = typeof v === "number" ? new Date(v * 1000) : new Date(v);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return e.capturedAt;
}

function insufficient(cond: EngineCondition, notes: string[]): Omit<Measurement, "inputHash"> {
  return { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: "", observedHigh: "", sampleCount: 0, sourceEvidenceKeys: [], notes };
}

export function measure(cond: EngineCondition, ctx: EngineContext, allEvidence: EngineEvidence[], allReadings: EngineReading[]): Measurement {
  const metric = METRICS[cond.metric];
  if (!metric) throw new Error(`Unknown metric ${cond.metric}`);
  // Only evidence that is registered on-chain may be cited.
  const evidence = allEvidence.filter((e) => e.registeredOnChain && metric.evidence.includes(e.type as never));
  const registeredKeys = new Set(evidence.map((e) => e.evidenceKey));
  const readings = allReadings.filter((r) => registeredKeys.has(r.evidenceKey));
  const notes: string[] = [];
  let result: Omit<Measurement, "inputHash">;

  const inWindow = (d: Date) =>
    (!ctx.startedAt || d.getTime() >= ctx.startedAt.getTime()) && (!ctx.deliveredAt || d.getTime() <= ctx.deliveredAt.getTime());

  switch (cond.metric) {
    case "delivery_unix_ts":
    case "pickup_unix_ts": {
      const keys = cond.metric === "delivery_unix_ts" ? ["deliveredAt", "timestamp"] : ["pickedUpAt", "timestamp"];
      const times = evidence.map((e) => ({ key: e.evidenceKey, at: metaTime(e, ...keys) })).filter((x): x is { key: string; at: Date } => !!x.at);
      if (!times.length) {
        result = insufficient(cond, ["No registered timestamp evidence"]);
        break;
      }
      const secs = times.map((t) => Math.floor(t.at.getTime() / 1000));
      if (new Set(secs).size > 1) notes.push("Timestamp sources disagree; the rule is checked against the full range");
      result = {
        conditionKey: cond.conditionKey,
        metric: cond.metric,
        observedLow: String(Math.min(...secs)),
        observedHigh: String(Math.max(...secs)),
        sampleCount: secs.length,
        sourceEvidenceKeys: times.map((t) => t.key),
        notes,
      };
      break;
    }
    case "temperature_milli_c": {
      const temps = readings.filter((r) => r.kind === "TEMPERATURE" && typeof r.temperature === "number" && inWindow(r.recordedAt));
      temps.sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
      if (!temps.length) {
        result = insufficient(cond, ["No temperature readings within the trip window"]);
        break;
      }
      if (cond.maxGapMinutes && cond.maxGapMinutes > 0) {
        const maxGapMs = cond.maxGapMinutes * 60_000;
        const series = [ctx.startedAt, ...temps.map((t) => t.recordedAt), ctx.deliveredAt].filter((d): d is Date => !!d);
        let worst = 0;
        for (let i = 1; i < series.length; i++) worst = Math.max(worst, series[i].getTime() - series[i - 1].getTime());
        if (worst > maxGapMs) {
          result = insufficient(cond, [
            `Telemetry gap of ${Math.round(worst / 60_000)} min exceeds the agreed maximum of ${cond.maxGapMinutes} min — compliance cannot be established`,
          ]);
          break;
        }
      }
      const milli = temps.map((t) => Math.round(t.temperature! * 1000));
      result = {
        conditionKey: cond.conditionKey,
        metric: cond.metric,
        observedLow: String(Math.min(...milli)),
        observedHigh: String(Math.max(...milli)),
        sampleCount: milli.length,
        sourceEvidenceKeys: [...new Set(temps.map((t) => t.evidenceKey))].sort(),
        notes,
      };
      break;
    }
    case "delivery_distance_m": {
      if (!ctx.destination) {
        result = insufficient(cond, ["SLA has no destination geofence"]);
        break;
      }
      const fixes = readings
        .filter((r) => r.kind === "GPS" && r.lat != null && r.lng != null && (!ctx.deliveredAt || r.recordedAt <= ctx.deliveredAt))
        .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
      const last = fixes[fixes.length - 1];
      if (!last) {
        result = insufficient(cond, ["No GPS fix at or before delivery"]);
        break;
      }
      const d = Math.round(haversineMetres({ lat: last.lat!, lng: last.lng! }, ctx.destination));
      result = { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: String(d), observedHigh: String(d), sampleCount: 1, sourceEvidenceKeys: [last.evidenceKey], notes };
      break;
    }
    case "route_max_deviation_m": {
      if (!ctx.approvedRoute || ctx.approvedRoute.length < 2) {
        result = insufficient(cond, ["SLA has no approved route corridor"]);
        break;
      }
      const fixes = readings.filter((r) => r.kind === "GPS" && r.lat != null && r.lng != null && inWindow(r.recordedAt));
      if (!fixes.length) {
        result = insufficient(cond, ["No GPS evidence within the trip window"]);
        break;
      }
      const dists = fixes.map((f) => Math.round(distanceToPolylineMetres({ lat: f.lat!, lng: f.lng! }, ctx.approvedRoute!)));
      result = {
        conditionKey: cond.conditionKey,
        metric: cond.metric,
        observedLow: String(Math.min(...dists)),
        observedHigh: String(Math.max(...dists)),
        sampleCount: dists.length,
        sourceEvidenceKeys: [...new Set(fixes.map((f) => f.evidenceKey))].sort(),
        notes,
      };
      break;
    }
    case "transit_duration_s": {
      const pick = evidence.filter((e) => e.type === "PICKUP_TIMESTAMP").map((e) => ({ k: e.evidenceKey, at: metaTime(e, "pickedUpAt", "timestamp") }));
      const del = evidence.filter((e) => e.type === "DELIVERY_TIMESTAMP").map((e) => ({ k: e.evidenceKey, at: metaTime(e, "deliveredAt", "timestamp") }));
      const p = pick.filter((x) => x.at).sort((a, b) => a.at!.getTime() - b.at!.getTime())[0];
      const d = del.filter((x) => x.at).sort((a, b) => b.at!.getTime() - a.at!.getTime())[0];
      if (!p || !d) {
        result = insufficient(cond, ["Both pickup and delivery timestamp evidence are required"]);
        break;
      }
      const secs = Math.max(0, Math.floor((d.at!.getTime() - p.at!.getTime()) / 1000));
      result = { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: String(secs), observedHigh: String(secs), sampleCount: 1, sourceEvidenceKeys: [p.k, d.k].sort(), notes };
      break;
    }
    case "exception_count": {
      // Zero exceptions is a valid observation only if we can cite the record set we counted from.
      const cited = evidence.length ? evidence.map((e) => e.evidenceKey) : allEvidence.filter((e) => e.registeredOnChain).map((e) => e.evidenceKey).slice(0, 1);
      if (!cited.length) {
        result = insufficient(cond, ["No registered evidence for this shipment"]);
        break;
      }
      const n = evidence.length;
      result = { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: String(n), observedHigh: String(n), sampleCount: 1, sourceEvidenceKeys: cited.sort(), notes };
      break;
    }
    case "epod_present": {
      const any = allEvidence.filter((e) => e.registeredOnChain);
      if (!any.length) {
        result = insufficient(cond, ["No registered evidence for this shipment"]);
        break;
      }
      const v = evidence.length > 0 ? 1 : 0;
      result = {
        conditionKey: cond.conditionKey,
        metric: cond.metric,
        observedLow: String(v),
        observedHigh: String(v),
        sampleCount: 1,
        sourceEvidenceKeys: (v ? evidence : any.slice(0, 1)).map((e) => e.evidenceKey).sort(),
        notes,
      };
      break;
    }
    case "seal_intact": {
      if (!evidence.length) {
        result = insufficient(cond, ["No registered seal events"]);
        break;
      }
      const flags = evidence.map((e) => e.metadata?.sealIntact);
      if (flags.some((f) => typeof f !== "boolean")) {
        result = insufficient(cond, ["A seal event does not record whether the seal was intact"]);
        break;
      }
      const v = flags.every((f) => f === true) ? 1 : 0;
      result = { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: String(v), observedHigh: String(v), sampleCount: flags.length, sourceEvidenceKeys: evidence.map((e) => e.evidenceKey).sort(), notes };
      break;
    }
    case "quantity_delivered": {
      const qs = evidence
        .map((e) => ({ k: e.evidenceKey, q: e.metadata?.quantity }))
        .filter((x): x is { k: string; q: number } => typeof x.q === "number" && Number.isFinite(x.q));
      if (!qs.length) {
        result = insufficient(cond, ["No registered evidence records a delivered quantity"]);
        break;
      }
      const vals = qs.map((x) => Math.round(x.q));
      result = { conditionKey: cond.conditionKey, metric: cond.metric, observedLow: String(Math.min(...vals)), observedHigh: String(Math.max(...vals)), sampleCount: vals.length, sourceEvidenceKeys: qs.map((x) => x.k).sort(), notes };
      break;
    }
    default:
      throw new Error(`No measurement implemented for ${cond.metric}`);
  }

  const cited = new Set(result.sourceEvidenceKeys);
  const inputHash = hashCanonical({
    condition: cond,
    metric: result.metric,
    observedLow: result.observedLow,
    observedHigh: result.observedHigh,
    sampleCount: result.sampleCount,
    evidence: allEvidence.filter((e) => cited.has(e.evidenceKey)).map((e) => ({ key: e.evidenceKey, hash: e.contentHash })).sort((a, b) => a.key.localeCompare(b.key)),
  });
  return { ...result, inputHash };
}

/** Exact mirror of contracts/fleet_sla.py::evaluate_rule (preview only). */
export function evaluateRule(operator: Operator, a: string, b: string, low: number, high: number, samples: number): ConditionOutcome {
  if (samples <= 0) return "INSUFFICIENT_EVIDENCE";
  const A = a === "" ? 0 : Number(a);
  const B = b === "" ? 0 : Number(b);
  let ok: boolean;
  switch (operator) {
    case "equals":
      ok = low === A && high === A;
      break;
    case "not_equals":
      ok = low !== A && high !== A && !(low < A && A < high);
      break;
    case "less_than":
    case "duration_less_than":
    case "count_less_than":
      ok = high < A;
      break;
    case "less_than_or_equal":
    case "within_geofence":
    case "before_timestamp":
      ok = high <= A;
      break;
    case "greater_than":
      ok = low > A;
      break;
    case "greater_than_or_equal":
    case "after_timestamp":
      ok = low >= A;
      break;
    case "between":
      ok = low >= A && high <= B;
      break;
    case "boolean_true":
      ok = low === 1 && high === 1;
      break;
    default:
      throw new Error(`Unknown operator ${operator as string}`);
  }
  return ok ? "COMPLIANT" : "BREACH";
}

/** Mirror of contracts/fleet_sla.py::compute_final_outcome (preview/explanation only). */
export function computeFinalOutcome(
  results: { severity: string; outcome: ConditionOutcome }[],
  breachSeverities: string[],
  insufficientPolicy: string,
): "PASS" | "PARTIAL_BREACH" | "BREACH" | "INSUFFICIENT_EVIDENCE" {
  let full = false;
  let partial = false;
  let insufficient = false;
  for (const { severity, outcome } of results) {
    const eff = outcome === "INSUFFICIENT_EVIDENCE" && insufficientPolicy === "TREAT_AS_BREACH" ? "BREACH" : outcome;
    if (eff === "BREACH") {
      if (breachSeverities.includes(severity)) full = true;
      else partial = true;
    } else if (eff === "INSUFFICIENT_EVIDENCE" && severity !== "MINOR") insufficient = true;
  }
  if (full) return "BREACH";
  if (insufficient) return "INSUFFICIENT_EVIDENCE";
  if (partial) return "PARTIAL_BREACH";
  return "PASS";
}
