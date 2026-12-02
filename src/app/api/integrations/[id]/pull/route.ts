import { z } from "zod";
import { handler, json, readJson } from "@/lib/api";
import { requireOrg } from "@/lib/auth/context";
import { pullRestTelemetry } from "@/lib/services/integrations";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const body = z.object({ shipmentId: z.string().min(3) });

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireOrg();
  enforceRateLimit(req, "telemetry-pull", 10, 60_000, ctx.userId);
  const { id } = await params;
  const { shipmentId } = body.parse(await readJson(req));
  const created = await pullRestTelemetry(ctx, id, shipmentId);
  return json({ evidence: created.map((e) => ({ id: e.id, key: e.evidenceKey })) }, 201);
});
