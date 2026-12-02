/**
 * Deterministic metric catalogue. Each metric is measured off-chain from
 * registered evidence and compared ON-CHAIN against the agreed rule.
 *
 * All values are integers in a base unit so on-chain comparison never uses
 * floating point: temperature in milli-degrees C, distances in metres,
 * timestamps in unix seconds, durations in seconds.
 */
import type { EvidenceType } from "@/generated/prisma/client";

export const OPERATORS = [
  "equals",
  "not_equals",
  "less_than",
  "less_than_or_equal",
  "greater_than",
  "greater_than_or_equal",
  "between",
  "within_geofence",
  "before_timestamp",
  "after_timestamp",
  "duration_less_than",
  "count_less_than",
  "boolean_true",
] as const;
export type Operator = (typeof OPERATORS)[number];

export const OPERATOR_LABELS: Record<Operator, string> = {
  equals: "equals",
  not_equals: "does not equal",
  less_than: "less than",
  less_than_or_equal: "at most",
  greater_than: "greater than",
  greater_than_or_equal: "at least",
  between: "between",
  within_geofence: "within geofence radius",
  before_timestamp: "on or before",
  after_timestamp: "on or after",
  duration_less_than: "shorter than",
  count_less_than: "fewer than",
  boolean_true: "is confirmed",
};

export type MetricUnit = "timestamp" | "celsius" | "metres" | "minutes" | "count" | "boolean" | "units";

export interface MetricDefinition {
  id: string;
  label: string;
  description: string;
  unit: MetricUnit;
  /** multiply the display value by this to get the on-chain base unit */
  scale: number;
  operators: Operator[];
  evidence: EvidenceType[];
  supportsGapRule?: boolean;
}

export const METRICS: Record<string, MetricDefinition> = {
  delivery_unix_ts: {
    id: "delivery_unix_ts",
    label: "Delivery time",
    description: "Delivery time recorded in delivery-timestamp or ePOD evidence. If sources disagree, the latest time is used.",
    unit: "timestamp",
    scale: 1,
    operators: ["before_timestamp", "after_timestamp"],
    evidence: ["DELIVERY_TIMESTAMP", "EPOD"],
  },
  pickup_unix_ts: {
    id: "pickup_unix_ts",
    label: "Pickup time",
    description: "Pickup time recorded in pickup-timestamp evidence.",
    unit: "timestamp",
    scale: 1,
    operators: ["before_timestamp", "after_timestamp"],
    evidence: ["PICKUP_TIMESTAMP"],
  },
  temperature_milli_c: {
    id: "temperature_milli_c",
    label: "Cargo temperature",
    description: "Minimum and maximum of all temperature readings between trip start and delivery.",
    unit: "celsius",
    scale: 1000,
    operators: ["between", "less_than_or_equal", "greater_than_or_equal", "less_than", "greater_than"],
    evidence: ["TEMPERATURE_READING", "TELEMETRY_SUMMARY"],
    supportsGapRule: true,
  },
  delivery_distance_m: {
    id: "delivery_distance_m",
    label: "Distance from destination at delivery",
    description: "Distance from the delivery geofence centre to the last GPS fix at or before delivery.",
    unit: "metres",
    scale: 1,
    operators: ["within_geofence"],
    evidence: ["GPS_POINT", "ROUTE_TRACE", "TELEMETRY_SUMMARY"],
  },
  route_max_deviation_m: {
    id: "route_max_deviation_m",
    label: "Maximum distance from approved corridor",
    description: "Largest distance of any GPS fix from the approved route polyline.",
    unit: "metres",
    scale: 1,
    operators: ["less_than_or_equal", "less_than"],
    evidence: ["GPS_POINT", "ROUTE_TRACE", "TELEMETRY_SUMMARY"],
  },
  transit_duration_s: {
    id: "transit_duration_s",
    label: "Transit duration",
    description: "Time between recorded pickup and recorded delivery.",
    unit: "minutes",
    scale: 60,
    operators: ["duration_less_than"],
    evidence: ["PICKUP_TIMESTAMP", "DELIVERY_TIMESTAMP"],
  },
  exception_count: {
    id: "exception_count",
    label: "Exception events",
    description: "Number of exception events registered for the shipment.",
    unit: "count",
    scale: 1,
    operators: ["count_less_than", "equals"],
    evidence: ["EXCEPTION_EVENT"],
  },
  epod_present: {
    id: "epod_present",
    label: "Proof of delivery submitted",
    description: "At least one ePOD evidence record is registered.",
    unit: "boolean",
    scale: 1,
    operators: ["boolean_true"],
    evidence: ["EPOD"],
  },
  seal_intact: {
    id: "seal_intact",
    label: "Seal intact on arrival",
    description: "Every registered seal event records the seal as intact.",
    unit: "boolean",
    scale: 1,
    operators: ["boolean_true"],
    evidence: ["SEAL_EVENT"],
  },
  quantity_delivered: {
    id: "quantity_delivered",
    label: "Quantity delivered",
    description: "Quantity recorded on the ePOD / delivery record.",
    unit: "units",
    scale: 1,
    operators: ["equals", "greater_than_or_equal"],
    evidence: ["EPOD", "DELIVERY_TIMESTAMP"],
  },
};

export function toBaseUnits(metric: MetricDefinition, display: string): string {
  if (metric.unit === "timestamp") {
    const t = Date.parse(display);
    if (!Number.isFinite(t)) throw new Error("Invalid date/time");
    return String(Math.floor(t / 1000));
  }
  const n = Number(display);
  if (!Number.isFinite(n)) throw new Error("Invalid number");
  return String(Math.round(n * metric.scale));
}

export function fromBaseUnits(metric: MetricDefinition, base: string | null | undefined): string {
  if (base === null || base === undefined || base === "") return "—";
  const n = Number(base);
  if (metric.unit === "timestamp") return new Date(n * 1000).toISOString().replace(".000Z", "Z");
  if (metric.unit === "boolean") return n === 1 ? "yes" : "no";
  const v = n / metric.scale;
  const unit = { celsius: " °C", metres: " m", minutes: " min", count: "", units: " units", boolean: "", timestamp: "" }[metric.unit];
  return `${Number.isInteger(v) ? v : v.toFixed(2)}${unit}`;
}

export function describeRule(c: { metric: string | null; operator: string | null; thresholdA: string | null; thresholdB: string | null }): string {
  const m = c.metric ? METRICS[c.metric] : undefined;
  if (!m || !c.operator) return "—";
  const op = OPERATOR_LABELS[c.operator as Operator] ?? c.operator;
  if (c.operator === "boolean_true") return `${m.label} ${op}`;
  if (c.operator === "between") return `${m.label} ${op} ${fromBaseUnits(m, c.thresholdA)} and ${fromBaseUnits(m, c.thresholdB)}`;
  return `${m.label} ${op} ${fromBaseUnits(m, c.thresholdA)}`;
}
