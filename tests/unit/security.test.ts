import { describe, expect, it } from "vitest";
import { assertSafeOutboundUrl, assertUrlShape, isPrivateAddress, UnsafeUrlError } from "@/lib/security/ssrf";
import { signWebhook, verifyWebhookSignature } from "@/lib/security/webhook";
import { validateUpload, UploadRejected } from "@/lib/security/upload";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { buildSignInMessage, verifySignIn } from "@/lib/auth/wallet-signin";
import { privateKeyToAccount } from "viem/accounts";

describe("SSRF protection", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.5", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fc00::1", "fe80::1", "::ffff:10.0.0.1"])("blocks %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });
  it("allows public addresses", () => {
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(isPrivateAddress("2606:4700:4700::1111")).toBe(false);
  });
  it.each([
    "http://example.com/x",
    "https://user:pw@example.com/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://localhost/",
    "https://metadata.internal/",
    "https://example.com:8443/",
    "file:///etc/passwd",
  ])("rejects %s", (u) => {
    expect(() => assertUrlShape(u)).toThrow(UnsafeUrlError);
  });
  it("enforces allowed domains, including lookalikes", () => {
    expect(assertUrlShape("https://alerts.511.nv.gov/x", { allowedDomains: ["511.nv.gov"] }).hostname).toBe("alerts.511.nv.gov");
    expect(() => assertUrlShape("https://511.nv.gov.evil.com/", { allowedDomains: ["511.nv.gov"] })).toThrow(/allowed/);
  });
  it("rejects hosts that resolve to private addresses (DNS rebinding style)", async () => {
    await expect(assertSafeOutboundUrl("https://telemetry.example.com/x", { resolve: async () => [{ address: "10.0.0.8" }] })).rejects.toThrow(/non-public/);
    await expect(assertSafeOutboundUrl("https://telemetry.example.com/x", { resolve: async () => [{ address: "93.184.216.34" }, { address: "127.0.0.1" }] })).rejects.toThrow(/non-public/);
    await expect(assertSafeOutboundUrl("https://telemetry.example.com/x", { resolve: async () => [{ address: "93.184.216.34" }] })).resolves.toBeInstanceOf(URL);
  });
});

describe("webhook signatures", () => {
  const secret = "s3cr3t";
  const body = JSON.stringify({ shipment_id: "shp-x", evidence_type: "TEMPERATURE_READING" });
  const now = 1_800_000_000;
  it("accepts a valid signature", () => {
    const sig = signWebhook(secret, now, body);
    expect(verifyWebhookSignature({ secret, rawBody: body, timestampHeader: String(now), signatureHeader: `v1=${sig}`, now }).ok).toBe(true);
  });
  it("rejects tampered body, wrong secret, stale timestamp, missing headers", () => {
    const sig = signWebhook(secret, now, body);
    expect(verifyWebhookSignature({ secret, rawBody: body + " ", timestampHeader: String(now), signatureHeader: `v1=${sig}`, now }).ok).toBe(false);
    expect(verifyWebhookSignature({ secret: "other", rawBody: body, timestampHeader: String(now), signatureHeader: `v1=${sig}`, now }).ok).toBe(false);
    expect(verifyWebhookSignature({ secret, rawBody: body, timestampHeader: String(now - 301), signatureHeader: `v1=${signWebhook(secret, now - 301, body)}`, now }).ok).toBe(false);
    expect(verifyWebhookSignature({ secret, rawBody: body, timestampHeader: null, signatureHeader: null, now }).ok).toBe(false);
  });
});

describe("upload validation", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
  it("accepts a real PNG", () => {
    expect(validateUpload({ bytes: png, declaredMime: "image/png", filename: "a.png" })).toBe("image/png");
  });
  it("rejects spoofed content types and markup", () => {
    expect(() => validateUpload({ bytes: new TextEncoder().encode("<html><script>"), declaredMime: "application/pdf", filename: "x.pdf" })).toThrow(UploadRejected);
    expect(() => validateUpload({ bytes: new TextEncoder().encode("<script>alert(1)</script>"), declaredMime: "text/csv", filename: "x.csv" })).toThrow(UploadRejected);
    expect(() => validateUpload({ bytes: png, declaredMime: "application/x-msdownload", filename: "x.exe" })).toThrow(UploadRejected);
  });
  it("enforces the size limit", () => {
    process.env.EVIDENCE_MAX_BYTES = "4";
    expect(() => validateUpload({ bytes: png, declaredMime: "image/png", filename: "a.png" })).toThrow(/size/);
    delete process.env.EVIDENCE_MAX_BYTES;
  });
});

describe("secrets, rate limits, wallet sign-in", () => {
  it("round-trips encrypted secrets and detects tampering", () => {
    const enc = encryptSecret("token-123");
    expect(decryptSecret(enc)).toBe("token-123");
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });
  it("rate limits within a window", () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(checkRateLimit(k, 3, 60_000).ok).toBe(true);
    expect(checkRateLimit(k, 3, 60_000).ok).toBe(false);
  });
  it("verifies a wallet signature and rejects a different signer or domain", async () => {
    const acct = privateKeyToAccount(`0x${"11".repeat(32)}`);
    const other = privateKeyToAccount(`0x${"22".repeat(32)}`);
    const message = buildSignInMessage({ domain: "app.test", uri: "https://app.test", address: acct.address, nonce: "abc123", issuedAt: new Date().toISOString(), chainId: 61999 });
    const good = await acct.signMessage({ message });
    expect((await verifySignIn({ message, signature: good, expectedDomain: "app.test" })).ok).toBe(true);
    const bad = await other.signMessage({ message });
    expect((await verifySignIn({ message, signature: bad, expectedDomain: "app.test" })).ok).toBe(false);
    expect((await verifySignIn({ message, signature: good, expectedDomain: "evil.test" })).ok).toBe(false);
  });
});
