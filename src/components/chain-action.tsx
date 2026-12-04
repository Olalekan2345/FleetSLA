"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { sendContractWrite, type PreparedCall } from "@/lib/genlayer-browser";
import { cn, shortHash } from "@/lib/utils";

type Phase =
  | "idle"
  | "preparing"
  | "estimating"
  | "awaiting_wallet"
  | "submitted"
  | "processing"
  | "consensus_pending"
  | "execution_succeeded"
  | "finalized"
  | "execution_failed"
  | "undetermined"
  | "error";

const LABEL: Record<Phase, string> = {
  idle: "",
  preparing: "Preparing",
  estimating: "Estimating network fee",
  awaiting_wallet: "Awaiting wallet approval",
  submitted: "Submitted",
  processing: "Processing",
  consensus_pending: "Consensus pending — validators are evaluating",
  execution_succeeded: "Execution succeeded",
  finalized: "Finalized",
  execution_failed: "Execution failed — nothing changed",
  undetermined: "Validators did not reach agreement — nothing changed",
  error: "Error",
};

const BUSY: Phase[] = ["preparing", "estimating", "awaiting_wallet", "submitted", "processing", "consensus_pending"];

export interface ChainActionProps {
  label: string;
  /** Returns the exact call to sign (from a FleetSLA API route). */
  prepare: () => Promise<PreparedCall>;
  confirmText?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  disabled?: boolean;
  className?: string;
  onDone?: () => void;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export function prepareFrom(url: string, init?: RequestInit) {
  return () => fetchJson<PreparedCall>(url, init);
}

export function ChainAction({ label, prepare, confirmText, variant, size, disabled, className, onDone }: ChainActionProps) {
  const router = useRouter();
  const { address, connect, mismatch, hasProvider } = useWallet();
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [hash, setHash] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function poll(h: string) {
    const deadline = Date.now() + 15 * 60_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const s = await fetchJson<{ phase: Phase; effectsApplied: boolean; executionDetail: string | null }>(`/api/tx/${h}`);
        setPhase(s.phase);
        if (s.phase === "execution_failed" || s.phase === "undetermined") return;
        if ((s.phase === "execution_succeeded" || s.phase === "finalized") && s.effectsApplied) {
          router.refresh();
          onDone?.();
          return;
        }
      } catch {
        /* transient: keep polling */
      }
    }
  }

  async function run() {
    setError(null);
    setHash(null);
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      setPhase("preparing");
      const account = address ?? (await connect());
      if (!account) throw new Error(hasProvider ? "Connect your wallet first" : "No browser wallet detected");
      if (mismatch) throw new Error("Your wallet account differs from the signed-in account");
      const call = await prepare();
      const txHash = await sendContractWrite(account, call, (p) => setPhase(p));
      setHash(txHash);
      setPhase("submitted");
      await fetchJson("/api/tx", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": `tx-${txHash.slice(2, 40)}` },
        body: JSON.stringify({ hash: txHash, method: call.method, entityType: call.entityType, entityId: call.entityId, args: call.args }),
      });
      await poll(txHash);
    } catch (e) {
      const msg = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? String(e);
      setError(
        /rejected|denied/i.test(msg)
          ? "Transaction was rejected in your wallet."
          : /insufficient funds|exceeds (the )?balance|not enough/i.test(msg)
            ? "Not enough GEN on this network for the fee. Use “Get test GEN” in the sidebar, then try again."
            : msg,
      );
      setPhase("error");
    }
  }

  const busy = BUSY.includes(phase);
  const done = phase === "execution_succeeded" || phase === "finalized";
  const failed = phase === "execution_failed" || phase === "undetermined" || phase === "error";

  return (
    <div className={cn("inline-flex flex-col items-start gap-1", className)}>
      <Button variant={variant} size={size} onClick={run} disabled={disabled || busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {label}
      </Button>
      {phase !== "idle" ? (
        <div className={cn("flex items-center gap-1.5 text-xs", failed ? "text-bad-600" : done ? "text-ok-700" : "text-slate-600")}>
          {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : failed ? <CircleAlert className="h-3.5 w-3.5" /> : null}
          <span>{phase === "error" ? error : LABEL[phase]}</span>
          {hash ? <span className="font-mono text-slate-400">{shortHash(hash)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
