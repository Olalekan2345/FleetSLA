/**
 * Test-GEN top-up for the signed-in wallet on GenLayer Studio networks.
 *
 * Studio (localnet / studionet / studio devnet) exposes `sim_fundAccount`, which
 * credits valueless test GEN for paying transaction fees. It does not exist on
 * public testnets (Bradbury, Clarke), where users claim GEN from the official
 * faucet instead. Only the caller's own session wallet can be funded, only while
 * its balance is low, and requests are rate-limited.
 */
import { formatEther, parseEther } from "viem";
import { handler, json } from "@/lib/api";
import { HttpError, requireAuth } from "@/lib/auth/context";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getGenLayerConfig } from "@/config/genlayer";

const STUDIO_NETWORKS = new Set(["localnet", "studionet", "studioDevnet"]);
const TOP_UP = parseEther("10");
const LOW_BALANCE = parseEther("2");

async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => null)) as { result?: T; error?: { message?: string } } | null;
  if (!res.ok || !body || body.error || body.result === undefined) {
    throw new HttpError(502, `GenLayer network error: ${body?.error?.message ?? `HTTP ${res.status}`}`);
  }
  return body.result;
}

function setup() {
  const cfg = getGenLayerConfig();
  const available = STUDIO_NETWORKS.has(cfg.network.id) && !!cfg.rpcUrl;
  return { cfg, available };
}

async function balanceOf(rpcUrl: string, wallet: string) {
  return BigInt(await rpc<string>(rpcUrl, "eth_getBalance", [wallet, "latest"]));
}

export const GET = handler(async () => {
  const ctx = await requireAuth();
  const { cfg, available } = setup();
  if (!available) return json({ available: false, network: cfg.network.label, faucetUrl: cfg.network.faucetUrl });
  const balance = await balanceOf(cfg.rpcUrl!, ctx.wallet);
  return json({ available: true, network: cfg.network.label, balance: formatEther(balance), low: balance < LOW_BALANCE });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireAuth();
  enforceRateLimit(req, "faucet", 5, 60 * 60_000, ctx.userId);
  const { cfg, available } = setup();
  if (!available) throw new HttpError(400, `${cfg.network.label} has no built-in funding; use the network faucet${cfg.network.faucetUrl ? ` (${cfg.network.faucetUrl})` : ""}.`);
  const before = await balanceOf(cfg.rpcUrl!, ctx.wallet);
  if (before >= LOW_BALANCE) throw new HttpError(409, `This wallet already has ${formatEther(before)} GEN on ${cfg.network.label}.`);
  // 10 GEN in wei is exactly representable as a JSON number.
  await rpc<string>(cfg.rpcUrl!, "sim_fundAccount", [ctx.wallet, Number(TOP_UP)]);
  const after = await balanceOf(cfg.rpcUrl!, ctx.wallet);
  if (after <= before) throw new HttpError(502, "The network did not credit the wallet; try again shortly.");
  return json({ balance: formatEther(after), credited: formatEther(after - before), network: cfg.network.label });
});
