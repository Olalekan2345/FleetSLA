import { handler, json, readJson } from "@/lib/api";
import { requireOrg } from "@/lib/auth/context";
import { prepareDispute } from "@/lib/services/disputes";
import { getGenLayerConfig } from "@/config/genlayer";

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireOrg();
  const { id } = await params;
  const call = await prepareDispute(ctx, id, await readJson(req));
  const cfg = getGenLayerConfig();
  return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id }, 201);
});
