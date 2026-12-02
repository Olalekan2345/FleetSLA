import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { getShipmentForUser } from "@/lib/tenancy";
import { syncShipment } from "@/lib/chain/sync";

export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  const s = await getShipmentForUser(ctx, id);
  if (new URL(req.url).searchParams.get("sync") === "1" && s.status !== "DRAFT") await syncShipment(id).catch(() => null);
  return json({ shipment: await getShipmentForUser(ctx, id) });
});
