import { handler, json, readJson, withIdempotency } from "@/lib/api";
import { requireAuth, requireOrg } from "@/lib/auth/context";
import { createShipmentDraft, listShipments } from "@/lib/services/shipments";

export const GET = handler(async () => {
  const ctx = await requireAuth();
  return json({ shipments: await listShipments(ctx) });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  const body = await readJson(req);
  return withIdempotency(req, `${ctx.activeOrgId}:shipment-create`, async () => {
    const s = await createShipmentDraft(ctx, body);
    return { status: 201, body: { id: s.id } };
  });
});
