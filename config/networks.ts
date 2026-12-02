/**
 * Centralised GenLayer network catalogue.
 *
 * Values mirror https://docs.genlayer.com/developers/networks (read 2026-11-30)
 * and the chain presets shipped in genlayer-js 2.2.0. Never hardcode RPC URLs
 * elsewhere in the codebase — import from here.
 */

export type GenLayerNetworkId = "localnet" | "studionet" | "studioDevnet" | "testnetBradbury" | "testnetClarke";

export interface NetworkInfo {
  id: GenLayerNetworkId;
  label: string;
  /** Name accepted by genlayer-js `client.connect(...)` */
  connectName: GenLayerNetworkId;
  chainId: number;
  /** Default GenLayer node RPC. May be overridden with GENLAYER_RPC_URL. */
  rpcUrl: string | null;
  explorerUrl: string | null;
  faucetUrl: string | null;
  purpose: string;
  /** Requires a funded account (real testnet GEN) */
  requiresFunding: boolean;
  /** Whether a network-level appeal (Optimistic Democracy) is available */
  supportsAppeals: boolean;
  notes?: string;
}

export const NETWORKS: Record<GenLayerNetworkId, NetworkInfo> = {
  localnet: {
    id: "localnet",
    label: "Local GenLayer Studio",
    connectName: "localnet",
    chainId: 61127,
    rpcUrl: "http://localhost:4000/api",
    explorerUrl: "http://localhost:8080",
    faucetUrl: null,
    purpose: "Local development with full GenVM (requires Docker: `genlayer up`)",
    requiresFunding: false,
    supportsAppeals: true,
  },
  studionet: {
    id: "studionet",
    label: "GenLayer Studio Network",
    connectName: "studionet",
    chainId: 61999,
    rpcUrl: "https://studio.genlayer.com/api",
    explorerUrl: "https://explorer-studio.genlayer.com",
    faucetUrl: null,
    purpose: "Hosted full-consensus environment for application testing",
    requiresFunding: false,
    supportsAppeals: true,
    notes: "Not gasless: every write carries an estimated fee deposit (refunded in part). Rate-limited per IP.",
  },
  studioDevnet: {
    id: "studioDevnet",
    label: "GenLayer Studio Devnet (preview)",
    connectName: "studioDevnet",
    chainId: 61997,
    rpcUrl: "https://studio-dev.genlayer.com/api",
    explorerUrl: "https://explorer-studio-dev.genlayer.com",
    faucetUrl: null,
    purpose: "Release-candidate preview; may reset",
    requiresFunding: false,
    supportsAppeals: true,
  },
  testnetBradbury: {
    id: "testnetBradbury",
    label: "Testnet Bradbury",
    connectName: "testnetBradbury",
    chainId: 4221,
    rpcUrl: null, // use the genlayer-js preset unless GENLAYER_RPC_URL is set
    explorerUrl: "https://scan.testnet-chain.genlayer.com",
    faucetUrl: "https://testnet-faucet.genlayer.foundation",
    purpose: "Public testnet for new protocol features",
    requiresFunding: true,
    supportsAppeals: true,
  },
  testnetClarke: {
    id: "testnetClarke",
    label: "Testnet Clarke",
    connectName: "testnetClarke",
    chainId: 4221,
    rpcUrl: null,
    explorerUrl: "https://scan.testnet-chain.genlayer.com",
    faucetUrl: "https://testnet-faucet.genlayer.foundation",
    purpose: "Public testnet for contract testing",
    requiresFunding: true,
    supportsAppeals: true,
    notes: "As of 2026-11-30 the Clarke GenLayer node RPC (needed for reads) is not yet published.",
  },
};

export function isNetworkId(value: string | undefined | null): value is GenLayerNetworkId {
  return !!value && value in NETWORKS;
}
