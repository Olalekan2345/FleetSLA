"use client";
/**
 * Browser-side GenLayerJS client bound to the user's injected wallet
 * (EIP-1193 provider, e.g. MetaMask). The private key never leaves the wallet.
 */
import { createClient } from "genlayer-js";
import { localnet, studionet, studioDevnet, testnetBradbury, testnetClarke } from "genlayer-js/chains";
import type { GenLayerNetworkId } from "@/config/networks";

const PRESETS = { localnet, studionet, studioDevnet, testnetBradbury, testnetClarke } as const;

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, handler: (...args: unknown[]) => void): void;
  removeListener?(event: string, handler: (...args: unknown[]) => void): void;
}

export function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { ethereum?: Eip1193Provider }).ethereum ?? null) as Eip1193Provider | null;
}

export function publicNetworkId(): GenLayerNetworkId {
  return (process.env.NEXT_PUBLIC_GENLAYER_NETWORK as GenLayerNetworkId) || "studionet";
}

export function browserClient(account: `0x${string}`) {
  const provider = getInjectedProvider();
  if (!provider) throw new Error("No browser wallet found. Install MetaMask or another EIP-1193 wallet.");
  const network = publicNetworkId();
  const endpoint = process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || undefined;
  return {
    network,
    client: createClient({ chain: PRESETS[network], account, provider: provider as never, ...(endpoint ? { endpoint } : {}) }),
  };
}

/**
 * Ensure the wallet is on the configured GenLayer chain (add + switch if needed).
 * We deliberately do not use genlayer-js `client.connect()`: it also forces the
 * installation of a MetaMask-only Snap, which would lock out other EIP-1193 wallets.
 */
export async function ensureNetwork(network: GenLayerNetworkId = publicNetworkId()) {
  const provider = getInjectedProvider();
  if (!provider) throw new Error("No browser wallet found.");
  const chain = PRESETS[network];
  const chainIdHex = `0x${chain.id.toString(16)}`;
  const current = (await provider.request({ method: "eth_chainId" })) as string;
  if (String(current).toLowerCase() === chainIdHex) return;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainIdHex }] });
  } catch {
    const rpc = process.env.NEXT_PUBLIC_GENLAYER_RPC_URL || chain.rpcUrls.default.http[0];
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: chainIdHex, chainName: chain.name, rpcUrls: [rpc], nativeCurrency: chain.nativeCurrency, blockExplorerUrls: chain.blockExplorers?.default?.url ? [chain.blockExplorers.default.url] : undefined }],
    });
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainIdHex }] });
  }
}

const TRANSIENT = /unknown rpc error|fetch failed|network|timeout|timed out|ECONNRESET|429|503|502/i;

async function withTransientRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      const msg = `${(err as { shortMessage?: string })?.shortMessage ?? ""} ${(err as Error)?.message ?? err}`;
      if (!TRANSIENT.test(msg) || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw last;
}

export interface PreparedCall {
  method: string;
  args: (string | number)[];
  entityType: string;
  entityId: string;
  contractAddress: `0x${string}` | null;
  network: string;
}

/** Ensure the wallet is on the right network, estimate fees, and send the write. */
export async function sendContractWrite(account: `0x${string}`, call: PreparedCall, onPhase: (p: "estimating" | "awaiting_wallet") => void): Promise<`0x${string}`> {
  if (!call.contractAddress) throw new Error("Contract address is not configured");
  const { client, network } = browserClient(account);
  if (call.network !== network) throw new Error(`Server expects ${call.network} but the app is configured for ${network}`);
  await ensureNetwork(network);
  onPhase("estimating");
  // Fee estimation is a read-only simulation, so transient network errors are retried.
  // The write itself is never retried automatically (it could double-submit).
  const estimate = await withTransientRetry(() =>
    client.estimateTransactionFeesForWrite({ address: call.contractAddress!, functionName: call.method, args: call.args }),
  );
  onPhase("awaiting_wallet");
  const hash = await client.writeContract({
    address: call.contractAddress,
    functionName: call.method,
    args: call.args,
    fees: { distribution: estimate.distribution, messageAllocations: estimate.messageAllocations, feeValue: estimate.feeValue },
  });
  return String(hash) as `0x${string}`;
}

export async function submitAppeal(account: `0x${string}`, txId: `0x${string}`): Promise<`0x${string}`> {
  const { client, network } = browserClient(account);
  await ensureNetwork(network);
  const charge = await client.getAppealCharge({ txId });
  const hash = await client.appealTransaction({ txId, value: charge });
  return String(hash) as `0x${string}`;
}
