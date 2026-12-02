import { db } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError, requireAuth } from "@/lib/auth/context";
import { getShipmentForUser } from "@/lib/tenancy";
import { getStorage } from "@/lib/storage";

/** Authorized download of the original evidence file, re-verified against its hash. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const ev = await db.evidence.findUnique({ where: { id } });
  if (!ev || !ev.storageReference) throw new HttpError(404, "File not found");
  await getShipmentForUser(ctx, ev.shipmentId);
  const bytes = await getStorage().get(ev.storageReference);
  const { sha256Hex } = await import("@/lib/hashing");
  if (sha256Hex(bytes) !== ev.contentHash) throw new HttpError(409, "Stored file no longer matches its recorded hash");
  const inline = ev.mimeType?.startsWith("image/") || ev.mimeType === "application/pdf";
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": ev.mimeType ?? "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${ev.evidenceKey}"`,
      "x-content-sha256": ev.contentHash,
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "cache-control": "private, no-store",
    },
  });
});
