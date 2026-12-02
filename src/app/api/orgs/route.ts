import { handler, json, readJson } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { createOrganization } from "@/lib/services/orgs";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const POST = handler(async (req: Request) => {
  const ctx = await requireAuth();
  enforceRateLimit(req, "org-create", 5, 60_000, ctx.userId);
  const org = await createOrganization(ctx, await readJson(req));
  return json({ org }, 201);
});
