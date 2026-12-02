/**
 * Wallet sign-in (EIP-4361 style message, verified with viem).
 * The private key never leaves the user's wallet; we never request seed phrases.
 */
import { randomBytes } from "node:crypto";
import { getAddress, verifyMessage } from "viem";

export const NONCE_TTL_MS = 5 * 60 * 1000;

export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

export function buildSignInMessage(params: { domain: string; uri: string; address: string; nonce: string; issuedAt: string; chainId: number }): string {
  return [
    `${params.domain} wants you to sign in with your wallet:`,
    getAddress(params.address),
    "",
    "Sign in to FleetSLA. This signature proves wallet ownership and does not authorise any transaction or payment.",
    "",
    `URI: ${params.uri}`,
    "Version: 1",
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
  ].join("\n");
}

export interface ParsedSignIn {
  domain: string;
  address: string;
  uri: string;
  nonce: string;
  issuedAt: string;
}

export function parseSignInMessage(message: string): ParsedSignIn | null {
  const lines = message.split("\n");
  const header = /^(.+) wants you to sign in with your wallet:$/.exec(lines[0] ?? "");
  const address = lines[1]?.trim();
  const field = (name: string) => lines.find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2).trim();
  const uri = field("URI");
  const nonce = field("Nonce");
  const issuedAt = field("Issued At");
  if (!header || !address || !uri || !nonce || !issuedAt) return null;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
  return { domain: header[1], address, uri, nonce, issuedAt };
}

export async function verifySignIn(params: {
  message: string;
  signature: `0x${string}`;
  expectedDomain: string;
}): Promise<{ ok: true; address: string; nonce: string } | { ok: false; reason: string }> {
  const parsed = parseSignInMessage(params.message);
  if (!parsed) return { ok: false, reason: "Malformed sign-in message" };
  if (parsed.domain !== params.expectedDomain) return { ok: false, reason: "Domain mismatch" };
  const issued = Date.parse(parsed.issuedAt);
  if (!Number.isFinite(issued) || Math.abs(Date.now() - issued) > NONCE_TTL_MS) {
    return { ok: false, reason: "Sign-in message expired" };
  }
  const valid = await verifyMessage({
    address: getAddress(parsed.address),
    message: params.message,
    signature: params.signature,
  }).catch(() => false);
  if (!valid) return { ok: false, reason: "Invalid signature" };
  return { ok: true, address: parsed.address.toLowerCase(), nonce: parsed.nonce };
}
