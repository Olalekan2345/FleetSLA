"use client";

import * as React from "react";
import { Coins, Loader2 } from "lucide-react";

type Status =
  | { available: false; network: string; faucetUrl: string | null }
  | { available: true; network: string; balance: string; low: boolean };

/** Shows the session wallet's GEN balance on the app's network and, on GenLayer Studio, a top-up button. */
export function TestFunds() {
  const [status, setStatus] = React.useState<Status | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const res = await fetch("/api/faucet", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setStatus((await res.json()) as Status);
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch("/api/faucet", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<Status>) : null))
      .then((s) => {
        if (active && s) setStatus(s);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function topUp() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/faucet", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { error?: string; credited?: string };
      setMessage(res.ok ? `Added ${Number(data.credited).toLocaleString()} test GEN.` : (data.error ?? `Request failed (${res.status})`));
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;
  if (!status.available) {
    return status.faucetUrl ? (
      <a href={status.faucetUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-navy-100/80 underline hover:text-white">
        <Coins className="h-3.5 w-3.5" /> Get testnet GEN
      </a>
    ) : null;
  }
  const bal = Number(status.balance);
  return (
    <div className="mt-2">
      <div className="flex items-center gap-1.5 text-navy-100/80">
        <Coins className="h-3.5 w-3.5" />
        <span className="tabular">{bal.toLocaleString(undefined, { maximumFractionDigits: 4 })} GEN</span>
        <span className="text-navy-100/50">test tokens</span>
      </div>
      {status.low && (
        <button
          type="button"
          onClick={topUp}
          disabled={busy}
          className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 font-medium text-white hover:bg-white/20 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Coins className="h-3.5 w-3.5" />}
          Get test GEN
        </button>
      )}
      {message && <p className="mt-1.5 text-navy-100/80">{message}</p>}
    </div>
  );
}
