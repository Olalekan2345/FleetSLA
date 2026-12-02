/**
 * Payment adapter abstraction.
 *
 * FleetSLA does not move money in this release. GenLayer supports native value
 * transfers, but escrowed settlement requires an audited escrow design and a
 * real asset; until that exists the only adapter is `none`, which keeps every
 * settlement at NOT_CONFIGURED. Nothing is ever displayed as paid unless an
 * adapter returns a transaction that verifiably executed successfully.
 */
import type { SettlementStatus } from "@/generated/prisma/client";

export interface SettlementRequest {
  settlementId: string;
  consequence: string;
  amount: string | null;
  asset: string | null;
}

export interface SettlementExecution {
  txHash: string;
  network: string;
  /** Result of verifying the transaction on its network */
  executionSucceeded: boolean;
  error?: string;
}

export interface PaymentAdapter {
  readonly id: string;
  isConfigured(): boolean;
  execute(req: SettlementRequest): Promise<SettlementExecution>;
}

export class NotConfiguredPaymentAdapter implements PaymentAdapter {
  readonly id = "none";
  isConfigured() {
    return false;
  }
  async execute(): Promise<SettlementExecution> {
    throw new Error("No payment adapter is configured");
  }
}

export function getPaymentAdapter(): PaymentAdapter {
  const id = (process.env.PAYMENT_ADAPTER ?? "none").toLowerCase();
  if (id !== "none") {
    console.warn(`[payments] Unknown PAYMENT_ADAPTER "${id}" — falling back to none`);
  }
  return new NotConfiguredPaymentAdapter();
}

/**
 * The only function that decides a settlement's status after an execution
 * attempt. SETTLED requires a tx hash AND verified execution success.
 */
export function settlementStatusAfter(exec: SettlementExecution | null, err?: unknown): { status: SettlementStatus; error: string | null } {
  if (err || !exec) return { status: "FAILED", error: String((err as Error)?.message ?? err ?? "No execution result") };
  if (!exec.txHash) return { status: "FAILED", error: "Adapter returned no transaction hash" };
  if (!exec.executionSucceeded) return { status: "FAILED", error: exec.error ?? "Transaction execution failed" };
  return { status: "SETTLED", error: null };
}
