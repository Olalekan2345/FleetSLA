import { handler, json, readJson, withIdempotency } from "@/lib/api";
import { requireAuth, requireOrg } from "@/lib/auth/context";
import { createSlaDraft, listSlas } from "@/lib/services/slas";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const GET = handler(async () => {
  const ctx = await requireAuth();
  return json({ slas: await listSlas(ctx) });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  enforceRateLimit(req, "sla-create", 20, 60_000, ctx.userId);
  const body = await readJson(req);
  return withIdempotency(req, `${ctx.activeOrgId}:sla-create`, async () => {
    const sla = await createSlaDraft(ctx, body);
    return { status: 201, body: { id: sla.id, termsHash: sla.termsHash } };
  });
});
