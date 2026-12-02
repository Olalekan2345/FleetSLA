import { z } from "zod";
import { handler, json, readJson } from "@/lib/api";
import { HttpError, requireOrg } from "@/lib/auth/context";
import { completeOnboarding } from "@/lib/services/orgs";
import { storageStatus } from "@/lib/storage";

const body = z.object({ acknowledgeStorage: z.literal(true) });

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  body.parse(await readJson(req));
  const status = storageStatus();
  if (!status.configured) throw new HttpError(409, `Evidence storage is not configured: ${status.detail}`);
  const org = await completeOnboarding(ctx, ctx.activeOrgId, (process.env.EVIDENCE_STORAGE ?? "local").toLowerCase());
  return json({ org });
});
