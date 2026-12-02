import { z } from "zod";
import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { slaChainCall } from "@/lib/services/slas";
import { getGenLayerConfig } from "@/config/genlayer";

const method = z.enum(["create_sla", "accept_sla", "cancel_sla"]);

/** Returns the exact contract call the user's wallet will sign. */
export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const m = method.parse(new URL(req.url).searchParams.get("method"));
  const call = await slaChainCall(ctx, id, m);
  const cfg = getGenLayerConfig();
  return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id });
});
