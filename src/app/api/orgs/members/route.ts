import { handler, json, readJson } from "@/lib/api";
import { requireOrg } from "@/lib/auth/context";
import { addMember } from "@/lib/services/orgs";

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  const m = await addMember(ctx, ctx.activeOrgId, await readJson(req));
  return json({ membership: m }, 201);
});
