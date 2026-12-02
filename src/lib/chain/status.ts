/**
 * Maps GenLayer transaction state onto FleetSLA's UI lifecycle.
 *
 * Consensus status and execution result are independent: an ACCEPTED or
 * FINALIZED transaction can still have FINISHED_WITH_ERROR, in which case no
 * state changed. Business state is only updated after execution succeeded.
 */
import type { ChainTxStatus, ExecutionOutcome } from "@/generated/prisma/client";

export type UiTxPhase =
  | "preparing"
  | "awaiting_wallet"
  | "submitted"
  | "processing"
  | "consensus_pending"
  | "finalized"
  | "execution_succeeded"
  | "execution_failed"
  | "undetermined";

export const UI_PHASE_LABEL: Record<UiTxPhase, string> = {
  preparing: "Preparing",
  awaiting_wallet: "Awaiting wallet approval",
  submitted: "Submitted",
  processing: "Processing",
  consensus_pending: "Consensus pending",
  finalized: "Finalized",
  execution_succeeded: "Execution succeeded",
  execution_failed: "Execution failed",
  undetermined: "Validators did not agree",
};

export interface RawTxView {
  statusName?: string;
  txExecutionResultName?: string;
  lifecycle?: { state: string; phase?: string; outcome?: string };
}

export function classifyTransaction(tx: RawTxView): { status: ChainTxStatus; execution: ExecutionOutcome } {
  const lc = tx.lifecycle;
  const name = (tx.statusName ?? "").toUpperCase();
  let status: ChainTxStatus;
  if (lc?.state === "canceled" || name === "CANCELED") status = "CANCELED";
  else if (lc?.state === "finalized" || name === "FINALIZED") status = "FINALIZED";
  else if (lc?.state === "decided") {
    status = lc.outcome === "accepted" ? "ACCEPTED" : "UNDETERMINED";
  } else if (lc?.state === "processing") {
    status = lc.phase === "pending" || lc.phase === "uninitialized" ? "PROCESSING" : "CONSENSUS_PENDING";
  } else if (name === "ACCEPTED") status = "ACCEPTED";
  else if (name === "UNDETERMINED" || name.endsWith("TIMEOUT")) status = "UNDETERMINED";
  else if (name === "PENDING") status = "PROCESSING";
  else status = "CONSENSUS_PENDING";

  const decided = status === "ACCEPTED" || status === "FINALIZED";
  let execution: ExecutionOutcome = "UNKNOWN";
  if (decided) {
    if (tx.txExecutionResultName === "FINISHED_WITH_RETURN") execution = "SUCCEEDED";
    else if (tx.txExecutionResultName === "FINISHED_WITH_ERROR") execution = "FAILED";
  }
  if (status === "UNDETERMINED" || status === "CANCELED") execution = "FAILED";
  return { status, execution };
}

export function uiPhase(status: ChainTxStatus, execution: ExecutionOutcome): UiTxPhase {
  if (execution === "FAILED") return status === "UNDETERMINED" ? "undetermined" : "execution_failed";
  if (execution === "SUCCEEDED") return status === "FINALIZED" ? "finalized" : "execution_succeeded";
  if (status === "SUBMITTED") return "submitted";
  if (status === "PROCESSING") return "processing";
  return "consensus_pending";
}

/** Business effects may only be applied when this is true. */
export function mayApplyEffects(status: ChainTxStatus, execution: ExecutionOutcome): boolean {
  return (status === "ACCEPTED" || status === "FINALIZED") && execution === "SUCCEEDED";
}
