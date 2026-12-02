import { z } from "zod";
import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { HttpError } from "@/lib/auth/context";
import { verifySignIn } from "@/lib/auth/wallet-signin";
import { createSessionToken, setSessionCookie } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const body = z.object({ message: z.string().max(2000), signature: z.string().regex(/^0x[0-9a-fA-F]+$/) });

export const POST = handler(async (req: Request) => {
  enforceRateLimit(req, "auth-verify", 20, 60_000);
  const { message, signature } = body.parse(await readJson(req));
  const appUrl = new URL(process.env.APP_URL ?? "http://localhost:3000");
  const result = await verifySignIn({ message, signature: signature as `0x${string}`, expectedDomain: appUrl.host });
  if (!result.ok) throw new HttpError(401, result.reason);

  // Single-use nonce bound to this wallet
  const consumed = await db.authNonce.updateMany({
    where: { nonce: result.nonce, walletAddress: result.address, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (consumed.count !== 1) throw new HttpError(401, "Sign-in nonce is invalid or already used");

  const user = await db.user.upsert({
    where: { walletAddress: result.address },
    create: { walletAddress: result.address, lastLoginAt: new Date() },
    update: { lastLoginAt: new Date() },
    include: { memberships: true },
  });
  await setSessionCookie(await createSessionToken({ sub: user.id, wallet: user.walletAddress }));
  return json({ ok: true, needsOnboarding: user.memberships.length === 0 });
});
