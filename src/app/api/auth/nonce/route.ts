import { z } from "zod";
import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { buildSignInMessage, newNonce, NONCE_TTL_MS } from "@/lib/auth/wallet-signin";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getGenLayerConfig } from "@/config/genlayer";

const body = z.object({ address: z.string().regex(/^0x[0-9a-fA-F]{40}$/) });

export const POST = handler(async (req: Request) => {
  enforceRateLimit(req, "auth-nonce", 20, 60_000);
  const { address } = body.parse(await readJson(req));
  const appUrl = new URL(process.env.APP_URL ?? "http://localhost:3000");
  const nonce = newNonce();
  await db.authNonce.create({ data: { nonce, walletAddress: address.toLowerCase(), expiresAt: new Date(Date.now() + NONCE_TTL_MS) } });
  const message = buildSignInMessage({
    domain: appUrl.host,
    uri: appUrl.origin,
    address,
    nonce,
    issuedAt: new Date().toISOString(),
    chainId: getGenLayerConfig().network.chainId,
  });
  return json({ message });
});
