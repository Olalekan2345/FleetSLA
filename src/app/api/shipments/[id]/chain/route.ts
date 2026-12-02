import { z } from "zod";
import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { shipmentChainCall } from "@/lib/services/shipments";
import { getGenLayerConfig } from "@/config/genlayer";

const method = z.enum(["create_shipment", "start_trip", "submit_delivery", "close_evidence_collection", "finalize_shipment"]);

export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const sp = new URL(req.url).searchParams;
  const call = await shipmentChainCall(ctx, id, method.parse(sp.get("method")), {
    deliveredAt: sp.get("deliveredAt") ?? undefined,
    podEvidenceId: sp.get("podEvidenceId") ?? undefined,
  });
  const cfg = getGenLayerConfig();
  return json({ ...call, contractAddress: cfg.contractAddress, network: cfg.network.id });
});
