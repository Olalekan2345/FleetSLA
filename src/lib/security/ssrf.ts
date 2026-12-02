/**
 * SSRF protection for any URL the server may fetch (REST telemetry pulls) or
 * that will be registered as web evidence for validators.
 *
 * Rules: https only (http allowed only when explicitly enabled for local dev),
 * no credentials in URL, no IP-literal hosts, default port only, and every
 * resolved address must be public (no loopback, private, link-local, CGNAT,
 * multicast, reserved, or IPv6 ULA / mapped-private ranges).
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class UnsafeUrlError extends Error {}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

export function isPrivateIPv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(base) & mask);
  });
}

export function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (v === "::" || v === "::1") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (mapped) return isPrivateIPv4(mapped[1]);
  if (/^(fc|fd)/.test(v)) return true; // unique local
  if (/^fe[89ab]/.test(v)) return true; // link-local
  if (/^ff/.test(v)) return true; // multicast
  if (v.startsWith("2001:db8")) return true; // documentation
  if (v.startsWith("64:ff9b")) return true; // NAT64 can reach v4 internals
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isPrivateIPv4(ip);
  if (family === 6) return isPrivateIPv6(ip);
  return true;
}

export interface SafeUrlOptions {
  allowHttp?: boolean;
  allowedDomains?: string[]; // when set, host must equal or be a subdomain of one
  resolve?: (host: string) => Promise<{ address: string }[]>;
}

export function hostMatchesAllowlist(host: string, allowed: string[]): boolean {
  const h = host.toLowerCase();
  return allowed.some((d) => {
    const dom = d.toLowerCase();
    return h === dom || h.endsWith(`.${dom}`);
  });
}

/** Static checks (no DNS). Used for evidence URLs that only validators will fetch. */
export function assertUrlShape(raw: string, opts: SafeUrlOptions = {}): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("Invalid URL");
  }
  if (url.protocol !== "https:" && !(opts.allowHttp && url.protocol === "http:")) {
    throw new UnsafeUrlError("Only https URLs are allowed");
  }
  if (url.username || url.password) throw new UnsafeUrlError("Credentials in URLs are not allowed");
  if (url.port && url.port !== "443" && !(opts.allowHttp && url.port === "80")) {
    throw new UnsafeUrlError("Non-standard ports are not allowed");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) throw new UnsafeUrlError("IP-address hosts are not allowed");
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") {
    throw new UnsafeUrlError("Internal hostnames are not allowed");
  }
  if (opts.allowedDomains && opts.allowedDomains.length > 0 && !hostMatchesAllowlist(host, opts.allowedDomains)) {
    throw new UnsafeUrlError("Host is not in the allowed domain list");
  }
  if (raw.length > 512) throw new UnsafeUrlError("URL too long");
  return url;
}

/** Full check including DNS resolution. Call immediately before a server-side fetch. */
export async function assertSafeOutboundUrl(raw: string, opts: SafeUrlOptions = {}): Promise<URL> {
  const url = assertUrlShape(raw, opts);
  const resolver = opts.resolve ?? ((host: string) => lookup(host, { all: true, verbatim: true }));
  let records: { address: string }[];
  try {
    records = await resolver(url.hostname);
  } catch {
    throw new UnsafeUrlError("Host does not resolve");
  }
  if (records.length === 0 || records.some((r) => isPrivateAddress(r.address))) {
    throw new UnsafeUrlError("Host resolves to a non-public address");
  }
  return url;
}

/**
 * Fetch with SSRF protection: validates before the request, refuses redirects
 * (a redirect could point at an internal address), enforces a timeout and a
 * response size cap.
 */
export async function safeFetch(
  raw: string,
  init: RequestInit & { maxBytes?: number; timeoutMs?: number } = {},
  opts: SafeUrlOptions = {},
): Promise<{ status: number; body: Uint8Array; contentType: string | null }> {
  const url = await assertSafeOutboundUrl(raw, opts);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 10_000);
  try {
    const res = await fetch(url, { ...init, redirect: "manual", signal: controller.signal });
    if (res.status >= 300 && res.status < 400) throw new UnsafeUrlError("Redirects are not followed");
    const max = init.maxBytes ?? 5 * 1024 * 1024;
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > max) {
          controller.abort();
          throw new UnsafeUrlError("Response too large");
        }
        chunks.push(value);
      }
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      body.set(c, offset);
      offset += c.byteLength;
    }
    return { status: res.status, body, contentType: res.headers.get("content-type") };
  } finally {
    clearTimeout(timer);
  }
}
