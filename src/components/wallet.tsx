"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { getInjectedProvider } from "@/lib/genlayer-browser";
import { Button, Callout } from "@/components/ui";
import { shortHash } from "@/lib/utils";

interface WalletState {
  address: `0x${string}` | null;
  sessionWallet: string | null;
  hasProvider: boolean;
  connect: () => Promise<`0x${string}` | null>;
  mismatch: boolean;
}

const Ctx = React.createContext<WalletState | null>(null);

const noopSubscribe = () => () => undefined;
/** Whether an injected wallet exists (null during server render). */
function useHasProvider(): boolean | null {
  return React.useSyncExternalStore<boolean | null>(noopSubscribe, () => !!getInjectedProvider(), () => null);
}

export function WalletProvider({ sessionWallet, children }: { sessionWallet: string | null; children: React.ReactNode }) {
  const [address, setAddress] = React.useState<`0x${string}` | null>(null);
  const hasProvider = useHasProvider() ?? false;

  React.useEffect(() => {
    const p = getInjectedProvider();
    if (!p) return;
    p.request({ method: "eth_accounts" })
      .then((accs) => {
        const a = (accs as string[])[0];
        if (a) setAddress(a.toLowerCase() as `0x${string}`);
      })
      .catch(() => undefined);
    const onChange = (...args: unknown[]) => {
      const accs = args[0] as string[];
      setAddress(accs?.[0] ? (accs[0].toLowerCase() as `0x${string}`) : null);
    };
    p.on?.("accountsChanged", onChange);
    return () => p.removeListener?.("accountsChanged", onChange);
  }, []);

  const connect = React.useCallback(async () => {
    const p = getInjectedProvider();
    if (!p) return null;
    const accs = (await p.request({ method: "eth_requestAccounts" })) as string[];
    const a = (accs[0]?.toLowerCase() ?? null) as `0x${string}` | null;
    setAddress(a);
    return a;
  }, []);

  const mismatch = !!(address && sessionWallet && address !== sessionWallet.toLowerCase());
  return <Ctx.Provider value={{ address, sessionWallet, hasProvider, connect, mismatch }}>{children}</Ctx.Provider>;
}

export function useWallet() {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

export function WalletMismatchBanner() {
  const { mismatch, address, sessionWallet } = useWallet();
  if (!mismatch) return null;
  return (
    <div className="mb-4">
      <Callout tone="warn" title="Different wallet connected">
        You are signed in as {shortHash(sessionWallet)} but your wallet is set to {shortHash(address)}. Switch accounts in your wallet before signing
        transactions — FleetSLA rejects transactions sent from a wallet other than the signed-in one.
      </Callout>
    </div>
  );
}

/** Sign-in with wallet: nonce → personal_sign → server verification. Never requests keys or seed phrases. */
export function SignInWithWallet() {
  const router = useRouter();
  const [state, setState] = React.useState<"idle" | "connecting" | "signing" | "verifying">("idle");
  const [error, setError] = React.useState<string | null>(null);
  const hasProvider = useHasProvider();

  async function run() {
    setError(null);
    const p = getInjectedProvider();
    if (!p) return setError("No browser wallet detected.");
    try {
      setState("connecting");
      const [address] = (await p.request({ method: "eth_requestAccounts" })) as string[];
      const nonceRes = await fetch("/api/auth/nonce", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }) });
      if (!nonceRes.ok) throw new Error((await nonceRes.json()).error ?? "Could not start sign-in");
      const { message } = (await nonceRes.json()) as { message: string };
      setState("signing");
      const signature = (await p.request({ method: "personal_sign", params: [message, address] })) as string;
      setState("verifying");
      const res = await fetch("/api/auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, signature }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sign-in failed");
      router.replace(data.needsOnboarding ? "/onboarding" : "/overview");
      router.refresh();
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? String(e);
      setError(/rejected|denied/i.test(msg) ? "Signature request was rejected in your wallet." : msg);
    } finally {
      setState("idle");
    }
  }

  if (hasProvider === false) {
    return (
      <Callout tone="warn" title="No browser wallet detected">
        FleetSLA identifies parties by wallet address. Install an EIP-1193 wallet such as MetaMask, then reload this page. FleetSLA never asks for your
        private key or recovery phrase.
      </Callout>
    );
  }
  return (
    <div className="space-y-3">
      <Button size="lg" className="w-full" onClick={run} disabled={state !== "idle" || hasProvider === null}>
        {state === "idle" ? "Sign in with wallet" : state === "connecting" ? "Connecting wallet…" : state === "signing" ? "Confirm the signature in your wallet…" : "Verifying…"}
      </Button>
      {error ? <p className="text-sm text-bad-600">{error}</p> : null}
      <p className="text-xs text-slate-500">You will sign a plain-text message. It does not authorise any transaction or payment.</p>
    </div>
  );
}
