import { z } from "zod";
import { EVIDENCE_TYPES } from "@/lib/evidence/types";
import { METRICS, OPERATORS } from "@/lib/engine/metrics";

export const SEVERITIES = ["CRITICAL", "MAJOR", "MINOR"] as const;
export const CONSEQUENCES = ["NO_ACTION", "FLAG_FOR_REVIEW", "SERVICE_CREDIT", "PENALTY", "PAYMENT_RELEASE", "PAYMENT_HOLD", "PARTIAL_RELEASE"] as const;
export const INSUFFICIENT_POLICIES = ["INSUFFICIENT_EVIDENCE", "TREAT_AS_BREACH"] as const;

const domain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/, "Enter a bare domain such as 511.nv.gov");

const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

export const conditionInputSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    description: z.string().trim().max(1000).optional().default(""),
    conditionType: z.enum(["DETERMINISTIC", "JUDGMENT"]),
    severity: z.enum(SEVERITIES),
    consequence: z.enum(CONSEQUENCES),
    consequenceAmount: z
      .string()
      .trim()
      .regex(/^([0-9]{1,18}(\.[0-9]{1,6})?)?$/, "Amount must be a positive decimal")
      .optional()
      .default(""),
    consequenceCurrency: z.string().trim().max(12).optional().default(""),
    evidenceRequirements: z.array(z.enum(EVIDENCE_TYPES)).max(10).default([]),
    // deterministic
    metric: z.string().optional(),
    operator: z.enum(OPERATORS).optional(),
    thresholdA: z.string().trim().optional(), // display units
    thresholdB: z.string().trim().optional(),
    maxGapMinutes: z.number().int().min(1).max(1440).optional().nullable(),
    // judgment
    clause: z.string().trim().max(2000).optional().default(""),
    allowedDomains: z.array(domain).max(10).default([]),
    clauseApproved: z.boolean().optional().default(false),
  })
  .superRefine((c, ctx) => {
    if (c.conditionType === "DETERMINISTIC") {
      const m = c.metric ? METRICS[c.metric] : undefined;
      if (!m) return ctx.addIssue({ code: "custom", path: ["metric"], message: "Choose a measurable metric" });
      if (!c.operator || !m.operators.includes(c.operator)) {
        ctx.addIssue({ code: "custom", path: ["operator"], message: `Operator must be one of: ${m.operators.join(", ")}` });
      }
      if (c.operator !== "boolean_true" && !c.thresholdA) ctx.addIssue({ code: "custom", path: ["thresholdA"], message: "Threshold required" });
      if (c.operator === "between" && !c.thresholdB) ctx.addIssue({ code: "custom", path: ["thresholdB"], message: "Upper threshold required" });
    } else {
      if (!c.clause || c.clause.length < 20) ctx.addIssue({ code: "custom", path: ["clause"], message: "Write the clause in at least 20 characters" });
      if (!c.clauseApproved) ctx.addIssue({ code: "custom", path: ["clauseApproved"], message: "Review and approve the judgment clause before saving" });
      if (c.evidenceRequirements.includes("WEB_SOURCE") && c.allowedDomains.length === 0) {
        ctx.addIssue({ code: "custom", path: ["allowedDomains"], message: "Web evidence requires at least one allowed authoritative domain" });
      }
    }
    if (["SERVICE_CREDIT", "PENALTY", "PAYMENT_RELEASE", "PARTIAL_RELEASE"].includes(c.consequence) && !c.consequenceAmount) {
      ctx.addIssue({ code: "custom", path: ["consequenceAmount"], message: "Monetary consequences need an amount from your agreed terms" });
    }
  });

export const slaInputSchema = z
  .object({
    name: z.string().trim().min(3).max(140),
    description: z.string().trim().max(4000).optional().default(""),
    carrierWallet: z
      .string()
      .trim()
      .regex(/^0x[0-9a-fA-F]{40}$/, "Enter the carrier's wallet address")
      .transform((s) => s.toLowerCase()),
    effectiveFrom: z.string().optional().nullable(),
    effectiveTo: z.string().optional().nullable(),
    cargoRequirements: z.string().trim().max(2000).optional().default(""),
    origin: z.string().trim().max(300).optional().default(""),
    destination: z.string().trim().max(300).optional().default(""),
    destinationLat: z.number().min(-90).max(90).optional().nullable(),
    destinationLng: z.number().min(-180).max(180).optional().nullable(),
    destinationRadiusM: z.number().int().min(10).max(100_000).optional().nullable(),
    approvedRoute: z.array(latLng).max(500).optional().nullable(),
    corridorWidthM: z.number().int().min(50).max(50_000).optional().nullable(),
    deliveryWindowStart: z.string().optional().nullable(),
    deliveryWindowEnd: z.string().optional().nullable(),
    evidenceWindowHours: z.number().int().min(0).max(24 * 90),
    disputeWindowHours: z.number().int().min(0).max(24 * 180),
    breachSeverities: z.array(z.enum(SEVERITIES)).min(1),
    insufficientPolicy: z.enum(INSUFFICIENT_POLICIES),
    publishAmountsOnChain: z.boolean().default(false),
    notes: z.string().trim().max(4000).optional().default(""),
    conditions: z.array(conditionInputSchema).min(1).max(20),
  })
  .superRefine((s, ctx) => {
    if (s.effectiveFrom && s.effectiveTo && Date.parse(s.effectiveTo) < Date.parse(s.effectiveFrom)) {
      ctx.addIssue({ code: "custom", path: ["effectiveTo"], message: "End must be after start" });
    }
    if (s.deliveryWindowStart && s.deliveryWindowEnd && Date.parse(s.deliveryWindowEnd) < Date.parse(s.deliveryWindowStart)) {
      ctx.addIssue({ code: "custom", path: ["deliveryWindowEnd"], message: "Window end must be after start" });
    }
    const needsGeofence = s.conditions.some((c) => c.metric === "delivery_distance_m");
    if (needsGeofence && (s.destinationLat == null || s.destinationLng == null)) {
      ctx.addIssue({ code: "custom", path: ["destinationLat"], message: "A geofence condition needs destination coordinates" });
    }
    const needsRoute = s.conditions.some((c) => c.metric === "route_max_deviation_m");
    if (needsRoute && (!s.approvedRoute || s.approvedRoute.length < 2)) {
      ctx.addIssue({ code: "custom", path: ["approvedRoute"], message: "A corridor condition needs an approved route with at least two waypoints" });
    }
  });

export type SlaInput = z.infer<typeof slaInputSchema>;
export type ConditionInput = z.infer<typeof conditionInputSchema>;
