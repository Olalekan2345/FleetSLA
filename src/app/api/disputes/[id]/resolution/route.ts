import { handler, json, readJson } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { prepareResolution } from "@/lib/services/disputes";
import { getGenLayerConfig } from "@/config/genlayer";

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const call = await prepareResolution(ctx, id, await readJson(req));
  const cfg = getGenLayerConfig();
  return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id });
});
