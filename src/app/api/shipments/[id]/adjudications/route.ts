import { z } from "zod";
import { handler, readJson, withIdempotency } from "@/lib/api";
import { requireOrg } from "@/lib/auth/context";
import { prepareAdjudication } from "@/lib/services/evaluation";
import { getGenLayerConfig } from "@/config/genlayer";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const body = z.object({ conditionId: z.string().min(3) });

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireOrg();
  enforceRateLimit(req, "adjudication", 10, 60_000, ctx.userId);
  const { id } = await params;
  const { conditionId } = body.parse(await readJson(req));
  return withIdempotency(req, `${ctx.activeOrgId}:adjudicate:${id}:${conditionId}`, async () => {
    const call = await prepareAdjudication(ctx, id, conditionId);
    const cfg = getGenLayerConfig();
    return { status: 201, body: { ...call, contractAddress: cfg.contractAddress, network: cfg.network.id } };
  });
});
