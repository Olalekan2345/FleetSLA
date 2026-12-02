import { z } from "zod";
import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { HttpError, canWrite, requireOrg } from "@/lib/auth/context";

const body = z.object({ name: z.string().trim().min(2).max(120), reference: z.string().trim().max(60).optional() });

// Driver records are PRIVATE_OFFCHAIN: never sent to GenLayer.
export const GET = handler(async () => {
  const ctx = await requireOrg();
  return json({ drivers: await db.driver.findMany({ where: { orgId: ctx.activeOrgId }, orderBy: { name: "asc" } }) });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  if (!canWrite(ctx, ctx.activeOrgId)) throw new HttpError(403, "Read-only role");
  const input = body.parse(await readJson(req));
  return json({ driver: await db.driver.create({ data: { orgId: ctx.activeOrgId, ...input } }) }, 201);
});
