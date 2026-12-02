import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "fleetsla_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12;

export interface SessionClaims {
  sub: string; // user id
  wallet: string; // lowercase address
}

function secretKey(): Uint8Array {
  const raw = process.env.SESSION_SECRET;
  if (!raw) throw new Error("SESSION_SECRET is not set");
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 32) throw new Error("SESSION_SECRET must be at least 32 bytes (base64)");
  return new Uint8Array(bytes);
}

export async function createSessionToken(claims: SessionClaims): Promise<string> {
  return new SignJWT({ wallet: claims.wallet })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .setIssuer("fleetsla")
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: "fleetsla", algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.wallet !== "string") return null;
    return { sub: payload.sub, wallet: payload.wallet };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function readSession(): Promise<SessionClaims | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}
