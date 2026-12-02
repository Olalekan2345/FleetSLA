import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { measurementChainCall, planMeasurements } from "@/lib/services/evaluation";
import { getGenLayerConfig } from "@/config/genlayer";

/** GET: preview measurements. GET ?conditionId=…: the record_measurement call to sign. */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const conditionId = new URL(req.url).searchParams.get("conditionId");
  if (conditionId) {
    const call = await measurementChainCall(ctx, id, conditionId);
    const cfg = getGenLayerConfig();
    return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id });
  }
  return json({ plans: await planMeasurements(ctx, id) });
});
