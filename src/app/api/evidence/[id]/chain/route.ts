import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { evidenceChainCall } from "@/lib/services/evidence";
import { getGenLayerConfig } from "@/config/genlayer";

export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const call = await evidenceChainCall(ctx, id);
  const cfg = getGenLayerConfig();
  return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id });
});
