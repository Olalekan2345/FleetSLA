import { describe, expect, it } from "vitest";
import { classifyTransaction, mayApplyEffects, uiPhase } from "@/lib/chain/status";
import { settlementStatusAfter } from "@/lib/payments/adapter";
import { buildTerms, createSlaArgs, termsHash } from "@/lib/sla/terms";
import { slaInputSchema } from "@/lib/sla/schema";

describe("transaction lifecycle classification", () => {
  it("processing phases are not success", () => {
    const r = classifyTransaction({ lifecycle: { state: "processing", phase: "committing" }, statusName: "COMMITTING" });
    expect(r).toEqual({ status: "CONSENSUS_PENDING", execution: "UNKNOWN" });
    expect(mayApplyEffects(r.status, r.execution)).toBe(false);
  });
  it("accepted + FINISHED_WITH_RETURN is success", () => {
    const r = classifyTransaction({ lifecycle: { state: "decided", outcome: "accepted" }, statusName: "ACCEPTED", txExecutionResultName: "FINISHED_WITH_RETURN" });
    expect(r).toEqual({ status: "ACCEPTED", execution: "SUCCEEDED" });
    expect(mayApplyEffects(r.status, r.execution)).toBe(true);
    expect(uiPhase(r.status, r.execution)).toBe("execution_succeeded");
  });
  it("transaction execution failure: finalized but FINISHED_WITH_ERROR never applies effects", () => {
    const r = classifyTransaction({ lifecycle: { state: "finalized", outcome: "accepted" }, statusName: "FINALIZED", txExecutionResultName: "FINISHED_WITH_ERROR" });
    expect(r).toEqual({ status: "FINALIZED", execution: "FAILED" });
    expect(mayApplyEffects(r.status, r.execution)).toBe(false);
    expect(uiPhase(r.status, r.execution)).toBe("execution_failed");
  });
  it("validator disagreement (undetermined) is a failure", () => {
    const r = classifyTransaction({ lifecycle: { state: "decided", outcome: "undetermined" }, statusName: "UNDETERMINED" });
    expect(r.execution).toBe("FAILED");
    expect(uiPhase(r.status, r.execution)).toBe("undetermined");
  });
  it("finalized without an execution result is not assumed successful", () => {
    const r = classifyTransaction({ lifecycle: { state: "finalized" }, statusName: "FINALIZED" });
    expect(r.execution).toBe("UNKNOWN");
    expect(mayApplyEffects(r.status, r.execution)).toBe(false);
  });
});

describe("settlement", () => {
  it("is never marked settled when the transaction failed", () => {
    expect(settlementStatusAfter({ txHash: "0xabc", network: "studionet", executionSucceeded: false, error: "reverted" }).status).toBe("FAILED");
    expect(settlementStatusAfter(null, new Error("rpc down")).status).toBe("FAILED");
    expect(settlementStatusAfter({ txHash: "", network: "studionet", executionSucceeded: true }).status).toBe("FAILED");
  });
  it("is settled only with a tx hash and verified execution", () => {
    expect(settlementStatusAfter({ txHash: "0xabc", network: "studionet", executionSucceeded: true })).toEqual({ status: "SETTLED", error: null });
  });
});

describe("SLA terms", () => {
  const input = slaInputSchema.parse({
    name: "Test lane",
    carrierWallet: "0x" + "ab".repeat(20),
    evidenceWindowHours: 24,
    disputeWindowHours: 72,
    breachSeverities: ["CRITICAL"],
    insufficientPolicy: "INSUFFICIENT_EVIDENCE",
    conditions: [
      { title: "Cold chain", conditionType: "DETERMINISTIC", severity: "CRITICAL", consequence: "PENALTY", consequenceAmount: "500", consequenceCurrency: "USD", metric: "temperature_milli_c", operator: "between", thresholdA: "2", thresholdB: "8" },
      { title: "Deviation justified", conditionType: "JUDGMENT", severity: "MAJOR", consequence: "FLAG_FOR_REVIEW", clause: "Route deviations are permitted when required by a road closure.", allowedDomains: ["511.NV.gov"], clauseApproved: true },
    ],
  });
  it("produces a stable hash and contract args", () => {
    const t = buildTerms(input, { slaId: "sla-abc", shipperWallet: "0x" + "CD".repeat(20) });
    expect(termsHash(t)).toBe(termsHash(buildTerms(input, { slaId: "sla-abc", shipperWallet: "0x" + "cd".repeat(20) })));
    const args = createSlaArgs(t, termsHash(t));
    const conds = JSON.parse(args[3] as string);
    expect(conds[0]).toMatchObject({ condition_id: "c1-cold-chain", operator: "between", threshold_a: "2000", threshold_b: "8000", consequence_amount: "" });
    expect(conds[1]).toMatchObject({ condition_type: "JUDGMENT", allowed_domains: ["511.nv.gov"] });
    expect(args.slice(4)).toEqual([86400, 259200, "CRITICAL", "INSUFFICIENT_EVIDENCE"]);
  });
  it("rejects unapproved judgment clauses and monetary consequences without amounts", () => {
    const bad = slaInputSchema.safeParse({ ...input, conditions: [{ ...input.conditions[1], clauseApproved: false }] });
    expect(bad.success).toBe(false);
    const noAmount = slaInputSchema.safeParse({ ...input, conditions: [{ ...input.conditions[0], consequenceAmount: "" }] });
    expect(noAmount.success).toBe(false);
  });
});
