/**
 * Canonical SLA terms and the arguments sent to the Intelligent Contract.
 *
 * termsHash = sha256(canonicalJson(terms)). The carrier accepts by submitting
 * the same hash on-chain, proving both parties agreed to identical terms.
 */
import { hashCanonical } from "@/lib/hashing";
import { METRICS, toBaseUnits } from "@/lib/engine/metrics";
import type { SlaInput } from "./schema";

export function conditionKeyFor(index: number, title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `c${index + 1}-${slug || "condition"}`;
}

export interface CanonicalCondition {
  conditionKey: string;
  title: string;
  description: string;
  conditionType: "DETERMINISTIC" | "JUDGMENT";
  severity: string;
  consequence: string;
  consequenceAmount: string;
  consequenceCurrency: string;
  evidenceRequirements: string[];
  metric: string | null;
  operator: string | null;
  thresholdA: string | null; // base units
  thresholdB: string | null;
  maxGapMinutes: number | null;
  clause: string | null;
  allowedDomains: string[];
}

export function canonicalConditions(input: SlaInput): CanonicalCondition[] {
  return input.conditions.map((c, i) => {
    const m = c.metric ? METRICS[c.metric] : undefined;
    const det = c.conditionType === "DETERMINISTIC";
    return {
      conditionKey: conditionKeyFor(i, c.title),
      title: c.title,
      description: c.description ?? "",
      conditionType: c.conditionType,
      severity: c.severity,
      consequence: c.consequence,
      consequenceAmount: c.consequenceAmount ?? "",
      consequenceCurrency: c.consequenceCurrency ?? "",
      evidenceRequirements: [...c.evidenceRequirements].sort(),
      metric: det ? (c.metric ?? null) : null,
      operator: det ? (c.operator ?? null) : null,
      thresholdA: det && m && c.operator !== "boolean_true" && c.thresholdA ? toBaseUnits(m, c.thresholdA) : null,
      thresholdB: det && m && c.operator === "between" && c.thresholdB ? toBaseUnits(m, c.thresholdB) : null,
      maxGapMinutes: det && m?.supportsGapRule ? (c.maxGapMinutes ?? null) : null,
      clause: det ? null : c.clause,
      allowedDomains: det ? [] : [...c.allowedDomains].sort(),
    };
  });
}

export function buildTerms(input: SlaInput, params: { slaId: string; shipperWallet: string }) {
  return {
    version: 1,
    slaId: params.slaId,
    name: input.name,
    description: input.description ?? "",
    parties: { shipperWallet: params.shipperWallet.toLowerCase(), carrierWallet: input.carrierWallet.toLowerCase() },
    servicePeriod: { from: input.effectiveFrom ?? null, to: input.effectiveTo ?? null },
    cargoRequirements: input.cargoRequirements ?? "",
    origin: input.origin ?? "",
    destination: {
      label: input.destination ?? "",
      lat: input.destinationLat ?? null,
      lng: input.destinationLng ?? null,
      radiusM: input.destinationRadiusM ?? null,
    },
    approvedRoute: input.approvedRoute ?? null,
    corridorWidthM: input.corridorWidthM ?? null,
    deliveryWindow: { start: input.deliveryWindowStart ?? null, end: input.deliveryWindowEnd ?? null },
    evidenceWindowHours: input.evidenceWindowHours,
    disputeWindowHours: input.disputeWindowHours,
    decisionPolicy: { breachSeverities: [...input.breachSeverities].sort(), insufficientPolicy: input.insufficientPolicy },
    publishAmountsOnChain: input.publishAmountsOnChain,
    notes: input.notes ?? "",
    conditions: canonicalConditions(input),
  };
}

export type SlaTerms = ReturnType<typeof buildTerms>;

export function termsHash(terms: SlaTerms): string {
  return hashCanonical(terms);
}

/** Positional args for FleetSLARegistry.create_sla */
export function createSlaArgs(terms: SlaTerms, hash: string): (string | number)[] {
  const conditions = terms.conditions.map((c) => ({
    condition_id: c.conditionKey,
    title: c.title,
    condition_type: c.conditionType,
    clause: c.clause ?? "",
    severity: c.severity,
    consequence: c.consequence,
    // Amounts are commercially sensitive: only published if both parties opt in.
    consequence_amount: terms.publishAmountsOnChain ? c.consequenceAmount : "",
    consequence_currency: terms.publishAmountsOnChain ? c.consequenceCurrency : "",
    metric: c.metric ?? "",
    operator: c.operator ?? "",
    threshold_a: c.thresholdA ?? "",
    threshold_b: c.thresholdB ?? "",
    evidence_types: c.evidenceRequirements,
    allowed_domains: c.allowedDomains,
  }));
  return [
    terms.slaId,
    terms.parties.carrierWallet,
    hash,
    JSON.stringify(conditions),
    terms.evidenceWindowHours * 3600,
    terms.disputeWindowHours * 3600,
    terms.decisionPolicy.breachSeverities.join(","),
    terms.decisionPolicy.insufficientPolicy,
  ];
}
