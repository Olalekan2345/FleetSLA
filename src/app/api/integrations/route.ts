import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { requireOrg } from "@/lib/auth/context";
import { createIntegration } from "@/lib/services/integrations";

export const GET = handler(async () => {
  const ctx = await requireOrg();
  const list = await db.integration.findMany({
    where: { orgId: ctx.activeOrgId },
    select: { id: true, kind: true, name: true, config: true, enabled: true, lastSyncAt: true, lastError: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return json({ integrations: list });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  const result = await createIntegration(ctx, await readJson(req));
  return json({ id: result.integration.id, webhookSecret: result.webhookSecret }, 201);
});
