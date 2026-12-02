/**
 * Evidence provider adapters. FleetSLA is hardware-agnostic: every source of
 * evidence (file upload, CSV export, REST telemetry API, webhook, public web
 * page) is normalised into the same NormalizedEvidence shape.
 *
 * Implemented: manual_upload, csv_import, rest_telemetry, webhook, web_source.
 * Not implemented (and not claimed): any vendor-specific connector such as
 * Geotab or Samsara. Those can be added as further EvidenceProvider
 * implementations that map vendor payloads onto NormalizedEvidence.
 */
import type { EvidenceType } from "@/generated/prisma/client";
import { parseTelemetryCsv, type ParsedTelemetry } from "./csv";
import { safeFetch, assertUrlShape } from "@/lib/security/ssrf";

export interface NormalizedReading {
  kind: "TEMPERATURE" | "GPS";
  recordedAt: Date;
  temperature?: number;
  lat?: number;
  lng?: number;
}

export interface NormalizedEvidence {
  type: EvidenceType;
  source: EvidenceProviderId;
  sourceReference: string | null;
  capturedAt: Date | null;
  bytes: Uint8Array | null; // original bytes to store and hash (null for pure web references)
  mimeType: string | null;
  metadata: Record<string, unknown>;
  readings: NormalizedReading[];
  publicUri: string | null;
  suggestedSummary: string;
}

export type EvidenceProviderId = "manual_upload" | "csv_import" | "rest_telemetry" | "webhook" | "web_source";

export interface EvidenceProvider<Input> {
  readonly id: EvidenceProviderId;
  readonly label: string;
  normalize(input: Input): Promise<NormalizedEvidence[]>;
}

function summarizeTelemetry(t: ParsedTelemetry): string {
  const parts: string[] = [];
  if (t.temperature.length) {
    const temps = t.temperature.map((r) => r.temperature!);
    parts.push(
      `${t.temperature.length} temperature readings from ${t.temperature[0].recordedAt.toISOString()} to ${t.temperature[t.temperature.length - 1].recordedAt.toISOString()}; ` +
        `min ${Math.min(...temps).toFixed(2)} C, max ${Math.max(...temps).toFixed(2)} C.`,
    );
  }
  if (t.gps.length) {
    parts.push(`${t.gps.length} GPS points from ${t.gps[0].recordedAt.toISOString()} to ${t.gps[t.gps.length - 1].recordedAt.toISOString()}.`);
  }
  if (t.rejectedRows) parts.push(`${t.rejectedRows} malformed rows ignored.`);
  return parts.join(" ");
}

/** Direct file upload (photos, ePOD, documents, statements). */
export const manualUploadProvider: EvidenceProvider<{
  type: EvidenceType;
  bytes: Uint8Array;
  mimeType: string;
  filename: string;
  capturedAt: Date | null;
  summary: string;
}> = {
  id: "manual_upload",
  label: "Manual upload",
  async normalize(input) {
    return [
      {
        type: input.type,
        source: "manual_upload",
        sourceReference: input.filename,
        capturedAt: input.capturedAt,
        bytes: input.bytes,
        mimeType: input.mimeType,
        metadata: { filename: input.filename },
        readings: [],
        publicUri: null,
        suggestedSummary: input.summary,
      },
    ];
  },
};

/** CSV telemetry export from any logger / telematics portal. */
export const csvImportProvider: EvidenceProvider<{ bytes: Uint8Array; filename: string; summary?: string }> = {
  id: "csv_import",
  label: "CSV import",
  async normalize(input) {
    const parsed = parseTelemetryCsv(new TextDecoder().decode(input.bytes));
    const out: NormalizedEvidence[] = [];
    const type: EvidenceType = parsed.temperature.length && !parsed.gps.length ? "TEMPERATURE_READING" : parsed.gps.length && !parsed.temperature.length ? "ROUTE_TRACE" : "TELEMETRY_SUMMARY";
    if (!parsed.temperature.length && !parsed.gps.length) {
      throw new Error("CSV contains no valid temperature or GPS rows (expected columns: timestamp, temperature_c and/or lat, lng)");
    }
    out.push({
      type,
      source: "csv_import",
      sourceReference: input.filename,
      capturedAt: (parsed.temperature[0] ?? parsed.gps[0]).recordedAt,
      bytes: input.bytes,
      mimeType: "text/csv",
      metadata: { filename: input.filename, rows: parsed.temperature.length + parsed.gps.length, rejectedRows: parsed.rejectedRows },
      readings: [...parsed.temperature, ...parsed.gps],
      publicUri: null,
      suggestedSummary: input.summary?.trim() || summarizeTelemetry(parsed),
    });
    return out;
  },
};

/**
 * Generic REST telemetry pull. The endpoint must return CSV or JSON
 * `{ readings: [{ timestamp, temperature_c?, lat?, lng? }] }`. The URL passes
 * SSRF validation (public https host, no redirects, size cap) before fetching.
 */
export const restTelemetryProvider: EvidenceProvider<{ url: string; bearerToken?: string | null; allowedDomains?: string[] }> = {
  id: "rest_telemetry",
  label: "Generic REST telemetry",
  async normalize(input) {
    const headers: Record<string, string> = { accept: "application/json, text/csv" };
    if (input.bearerToken) headers.authorization = `Bearer ${input.bearerToken}`;
    const res = await safeFetch(input.url, { headers, maxBytes: 5 * 1024 * 1024, timeoutMs: 15_000 }, { allowedDomains: input.allowedDomains });
    if (res.status !== 200) throw new Error(`Telemetry endpoint returned HTTP ${res.status}`);
    let csvText: string;
    const text = new TextDecoder().decode(res.body);
    if ((res.contentType ?? "").includes("json")) {
      const data = JSON.parse(text) as { readings?: Record<string, unknown>[] };
      if (!Array.isArray(data.readings)) throw new Error("JSON telemetry must contain a `readings` array");
      csvText = ["timestamp,temperature_c,lat,lng", ...data.readings.map((r) => [r.timestamp, r.temperature_c ?? "", r.lat ?? "", r.lng ?? ""].join(","))].join("\n");
    } else {
      csvText = text;
    }
    const parsed = parseTelemetryCsv(csvText);
    if (!parsed.temperature.length && !parsed.gps.length) throw new Error("Telemetry endpoint returned no valid readings");
    const type: EvidenceType = parsed.temperature.length && !parsed.gps.length ? "TEMPERATURE_READING" : parsed.gps.length && !parsed.temperature.length ? "ROUTE_TRACE" : "TELEMETRY_SUMMARY";
    return [
      {
        type,
        source: "rest_telemetry",
        sourceReference: input.url,
        capturedAt: (parsed.temperature[0] ?? parsed.gps[0]).recordedAt,
        bytes: res.body, // exact bytes received are what gets hashed and stored
        mimeType: res.contentType?.split(";")[0] ?? "application/octet-stream",
        metadata: { url: input.url, rows: parsed.temperature.length + parsed.gps.length, rejectedRows: parsed.rejectedRows },
        readings: [...parsed.temperature, ...parsed.gps],
        publicUri: null,
        suggestedSummary: summarizeTelemetry(parsed),
      },
    ];
  },
};

/** Signed webhook payload (see src/lib/security/webhook.ts for verification). */
export interface WebhookPayload {
  shipment_id: string;
  evidence_type: EvidenceType;
  captured_at?: string;
  summary?: string;
  readings?: { timestamp: string; temperature_c?: number; lat?: number; lng?: number }[];
  data?: Record<string, unknown>;
}

export const webhookProvider: EvidenceProvider<{ rawBody: string; payload: WebhookPayload; deliveryId: string }> = {
  id: "webhook",
  label: "Signed webhook",
  async normalize(input) {
    const readings: NormalizedReading[] = [];
    for (const r of input.payload.readings ?? []) {
      const at = new Date(r.timestamp);
      if (Number.isNaN(at.getTime())) continue;
      if (typeof r.temperature_c === "number" && Number.isFinite(r.temperature_c)) readings.push({ kind: "TEMPERATURE", recordedAt: at, temperature: r.temperature_c });
      if (typeof r.lat === "number" && typeof r.lng === "number" && Math.abs(r.lat) <= 90 && Math.abs(r.lng) <= 180) {
        readings.push({ kind: "GPS", recordedAt: at, lat: r.lat, lng: r.lng });
      }
    }
    const captured = input.payload.captured_at ? new Date(input.payload.captured_at) : null;
    return [
      {
        type: input.payload.evidence_type,
        source: "webhook",
        sourceReference: input.deliveryId,
        capturedAt: captured && !Number.isNaN(captured.getTime()) ? captured : null,
        bytes: new TextEncoder().encode(input.rawBody),
        mimeType: "application/json",
        metadata: { deliveryId: input.deliveryId, data: input.payload.data ?? null },
        readings,
        publicUri: null,
        suggestedSummary: (input.payload.summary ?? "").slice(0, 1500),
      },
    ];
  },
};

/**
 * Public web source (road closure notice, weather alert, port status ...).
 * The server does NOT fetch it: GenLayer validators fetch it independently at
 * adjudication time, restricted to the condition's allowed domains. We only
 * validate its shape here and hash the URL + party summary.
 */
export const webSourceProvider: EvidenceProvider<{ url: string; summary: string; allowedDomains: string[] }> = {
  id: "web_source",
  label: "Public web source",
  async normalize(input) {
    const url = assertUrlShape(input.url, { allowedDomains: input.allowedDomains });
    const reference = JSON.stringify({ url: url.toString(), summary: input.summary });
    return [
      {
        type: "WEB_SOURCE",
        source: "web_source",
        sourceReference: url.toString(),
        capturedAt: new Date(),
        bytes: new TextEncoder().encode(reference),
        mimeType: "application/json",
        metadata: { domain: url.hostname },
        readings: [],
        publicUri: url.toString(),
        suggestedSummary: input.summary,
      },
    ];
  },
};

export const EVIDENCE_PROVIDERS = [manualUploadProvider, csvImportProvider, restTelemetryProvider, webhookProvider, webSourceProvider];
