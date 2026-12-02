/**
 * Upload validation: size limit, MIME allowlist, and magic-byte sniffing so a
 * file cannot claim to be a PDF while actually being HTML/script.
 */
export const ALLOWED_MIME = {
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "image/png": [[0x89, 0x50, 0x4e, 0x47]],
  "image/webp": [[0x52, 0x49, 0x46, 0x46]],
  "application/pdf": [[0x25, 0x50, 0x44, 0x46]],
  "text/csv": null,
  "application/json": null,
} as const satisfies Record<string, number[][] | null>;

export type AllowedMime = keyof typeof ALLOWED_MIME;

export function maxUploadBytes(): number {
  const n = Number(process.env.EVIDENCE_MAX_BYTES ?? 15 * 1024 * 1024);
  return Number.isFinite(n) && n > 0 ? n : 15 * 1024 * 1024;
}

export class UploadRejected extends Error {}

function looksBinary(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
  return sample.some((b) => b === 0);
}

export function validateUpload(params: { bytes: Uint8Array; declaredMime: string; filename: string }): AllowedMime {
  const { bytes, filename } = params;
  let mime = params.declaredMime.split(";")[0].trim().toLowerCase();
  if (mime === "application/vnd.ms-excel" && filename.toLowerCase().endsWith(".csv")) mime = "text/csv";
  if (!(mime in ALLOWED_MIME)) throw new UploadRejected(`File type ${mime || "unknown"} is not accepted`);
  if (bytes.byteLength === 0) throw new UploadRejected("Empty file");
  if (bytes.byteLength > maxUploadBytes()) throw new UploadRejected("File exceeds upload size limit");
  const signatures = ALLOWED_MIME[mime as AllowedMime];
  if (signatures) {
    const ok = signatures.some((sig) => sig.every((b, i) => bytes[i] === b));
    if (!ok) throw new UploadRejected("File content does not match its declared type");
  } else {
    if (looksBinary(bytes)) throw new UploadRejected("Text file contains binary content");
    const head = new TextDecoder().decode(bytes.subarray(0, 512)).toLowerCase();
    if (head.includes("<script") || head.includes("<html")) throw new UploadRejected("Markup is not accepted as data");
  }
  return mime as AllowedMime;
}
