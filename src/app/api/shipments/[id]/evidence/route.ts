import { z } from "zod";
import { handler, json } from "@/lib/api";
import { HttpError, requireOrg } from "@/lib/auth/context";
import { addEvidence } from "@/lib/services/evidence";
import { csvImportProvider, manualUploadProvider, webSourceProvider } from "@/lib/evidence/providers";
import { EVIDENCE_TYPES } from "@/lib/evidence/types";
import { maxUploadBytes, UploadRejected, validateUpload } from "@/lib/security/upload";
import { UnsafeUrlError } from "@/lib/security/ssrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getShipmentForUser } from "@/lib/tenancy";

const common = z.object({
  mode: z.enum(["file", "csv", "web", "statement"]),
  type: z.enum(EVIDENCE_TYPES).optional(),
  summary: z.string().max(1500).optional().default(""),
  capturedAt: z.string().optional().default(""),
  classification: z.enum(["PUBLIC", "HASH_ONLY", "PRIVATE_OFFCHAIN"]).optional(),
  url: z.string().max(512).optional(),
  // structured operational facts (used by deterministic metrics)
  deliveredAt: z.string().optional(),
  pickedUpAt: z.string().optional(),
  quantity: z.string().optional(),
  sealIntact: z.enum(["true", "false"]).optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
});

function parseDate(v?: string) {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, "Invalid date");
  return d;
}

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireOrg();
  enforceRateLimit(req, "evidence-upload", 30, 60_000, ctx.userId);
  const { id } = await params;
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxUploadBytes() + 64 * 1024) throw new HttpError(413, "Upload exceeds size limit");
  const form = await req.formData();
  // Empty form controls mean "not provided" (e.g. classification = default).
  const fields = common.parse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string" && v !== "")));
  const metadata: Record<string, unknown> = {};
  if (fields.deliveredAt) metadata.deliveredAt = parseDate(fields.deliveredAt)!.toISOString();
  if (fields.pickedUpAt) metadata.pickedUpAt = parseDate(fields.pickedUpAt)!.toISOString();
  if (fields.quantity) {
    const q = Number(fields.quantity);
    if (!Number.isFinite(q) || q < 0) throw new HttpError(400, "Invalid quantity");
    metadata.quantity = q;
  }
  if (fields.sealIntact) metadata.sealIntact = fields.sealIntact === "true";

  try {
    let items;
    if (fields.mode === "web") {
      if (!fields.url) throw new HttpError(400, "URL required");
      const shipment = await getShipmentForUser(ctx, id);
      const domains = [...new Set(shipment.sla.conditions.flatMap((c) => c.allowedDomains))];
      if (!domains.length) throw new HttpError(400, "No condition in this SLA accepts web sources");
      items = await webSourceProvider.normalize({ url: fields.url, summary: fields.summary, allowedDomains: domains });
    } else if (fields.mode === "statement") {
      if (!fields.type) throw new HttpError(400, "Evidence type required");
      if (fields.summary.trim().length < 10) throw new HttpError(400, "Write the statement (at least 10 characters)");
      const bytes = new TextEncoder().encode(JSON.stringify({ type: fields.type, text: fields.summary, metadata, at: new Date().toISOString(), by: ctx.wallet }));
      items = await manualUploadProvider.normalize({ type: fields.type, bytes, mimeType: "application/json", filename: "statement.json", capturedAt: parseDate(fields.capturedAt) ?? new Date(), summary: fields.summary });
    } else {
      const file = form.get("file");
      if (!(file instanceof File)) throw new HttpError(400, "File required");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = validateUpload({ bytes, declaredMime: file.type || "application/octet-stream", filename: file.name });
      if (fields.mode === "csv") {
        if (mime !== "text/csv") throw new HttpError(400, "Telemetry import expects a CSV file");
        items = await csvImportProvider.normalize({ bytes, filename: file.name, summary: fields.summary });
      } else {
        if (!fields.type) throw new HttpError(400, "Evidence type required");
        items = await manualUploadProvider.normalize({ type: fields.type, bytes, mimeType: mime, filename: file.name.slice(0, 200), capturedAt: parseDate(fields.capturedAt), summary: fields.summary });
      }
    }
    const created = await addEvidence(ctx, id, items, { summary: fields.summary, classification: fields.classification, metadata });
    return json({ evidence: created.map((e) => ({ id: e.id, key: e.evidenceKey, hash: e.contentHash })) }, 201);
  } catch (err) {
    if (err instanceof UploadRejected || err instanceof UnsafeUrlError) throw new HttpError(400, err.message);
    if (err instanceof Error && /CSV|readings|timestamp column/.test(err.message)) throw new HttpError(400, err.message);
    throw err;
  }
});
