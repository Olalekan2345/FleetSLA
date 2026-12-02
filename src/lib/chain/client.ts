/**
 * Server-side GenLayer read client (no account: it never signs).
 * All user writes are signed in the user's own wallet in the browser.
 */
import { createClient } from "genlayer-js";
import { localnet, studionet, studioDevnet, testnetBradbury, testnetClarke } from "genlayer-js/chains";
import { TransactionHashVariant } from "genlayer-js/types";
import { getGenLayerConfig } from "@/config/genlayer";
import { HttpError } from "@/lib/auth/context";

const PRESETS = { localnet, studionet, studioDevnet, testnetBradbury, testnetClarke } as const;

export function chainPreset() {
  const cfg = getGenLayerConfig();
  return PRESETS[cfg.network.id];
}

let readClient: ReturnType<typeof createClient> | null = null;

export function getReadClient() {
  if (!readClient) {
    const cfg = getGenLayerConfig();
    readClient = createClient({ chain: chainPreset(), ...(cfg.rpcUrl ? { endpoint: cfg.rpcUrl } : {}) });
  }
  return readClient;
}

export function requireContractAddress(): `0x${string}` {
  const cfg = getGenLayerConfig();
  if (!cfg.contractAddress) throw new HttpError(503, "GENLAYER_CONTRACT_ADDRESS is not configured");
  return cfg.contractAddress;
}

export async function readContract<T = unknown>(functionName: string, args: (string | number)[]): Promise<T> {
  const client = getReadClient();
  return (await client.readContract({
    address: requireContractAddress(),
    functionName,
    args,
    jsonSafeReturn: true,
    transactionHashVariant: TransactionHashVariant.LATEST_NONFINAL,
  })) as T;
}

/** Contract view errors (e.g. "[EXPECTED] Shipment not found") → null */
export async function tryReadContract<T = unknown>(functionName: string, args: (string | number)[]): Promise<T | null> {
  try {
    return await readContract<T>(functionName, args);
  } catch (err) {
    const msg = String((err as Error)?.message ?? err);
    if (msg.includes("not found") || msg.includes("No result")) return null;
    throw err;
  }
}

export { TransactionHashVariant };
