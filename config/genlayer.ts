/**
 * GenLayer runtime configuration (shared by server and browser).
 *
 * Browser code reads NEXT_PUBLIC_* values; server code also honours the
 * unprefixed GENLAYER_* variables required by the deployment spec.
 */
import { NETWORKS, isNetworkId, type GenLayerNetworkId, type NetworkInfo } from "./networks";

export interface GenLayerConfig {
  network: NetworkInfo;
  rpcUrl: string | null;
  contractAddress: `0x${string}` | null;
}

function pick(...values: (string | undefined)[]): string | undefined {
  for (const v of values) if (v && v.trim() !== "") return v.trim();
  return undefined;
}

export function getGenLayerConfig(): GenLayerConfig {
  const networkName = pick(process.env.GENLAYER_NETWORK, process.env.NEXT_PUBLIC_GENLAYER_NETWORK) ?? "studionet";
  if (!isNetworkId(networkName)) {
    throw new Error(`Unknown GENLAYER_NETWORK "${networkName}". Expected one of: ${Object.keys(NETWORKS).join(", ")}`);
  }
  const network = NETWORKS[networkName as GenLayerNetworkId];
  const rpcUrl = pick(process.env.GENLAYER_RPC_URL, process.env.NEXT_PUBLIC_GENLAYER_RPC_URL) ?? network.rpcUrl;
  const address = pick(process.env.GENLAYER_CONTRACT_ADDRESS, process.env.NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS);
  if (address && !/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error("GENLAYER_CONTRACT_ADDRESS must be a 20-byte hex address");
  }
  return { network, rpcUrl, contractAddress: (address as `0x${string}` | undefined) ?? null };
}

/** Contract method names (single source of truth for client + server). */
export const CONTRACT_METHODS = [
  "create_sla",
  "accept_sla",
  "cancel_sla",
  "create_shipment",
  "start_trip",
  "register_evidence",
  "submit_delivery",
  "close_evidence_collection",
  "record_measurement",
  "request_adjudication",
  "finalize_shipment",
  "open_dispute",
  "propose_resolution",
] as const;
export type ContractMethod = (typeof CONTRACT_METHODS)[number];
