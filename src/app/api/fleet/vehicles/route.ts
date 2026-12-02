import { z } from "zod";
import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { HttpError, canWrite, requireOrg } from "@/lib/auth/context";

const body = z.object({ registration: z.string().trim().min(2).max(30), label: z.string().trim().max(80).optional(), vehicleType: z.string().trim().max(40).optional() });

export const GET = handler(async () => {
  const ctx = await requireOrg();
  return json({ vehicles: await db.vehicle.findMany({ where: { orgId: ctx.activeOrgId }, orderBy: { registration: "asc" } }) });
});

export const POST = handler(async (req: Request) => {
  const ctx = await requireOrg();
  if (!canWrite(ctx, ctx.activeOrgId)) throw new HttpError(403, "Read-only role");
  const input = body.parse(await readJson(req));
  const exists = await db.vehicle.findUnique({ where: { orgId_registration: { orgId: ctx.activeOrgId, registration: input.registration } } });
  if (exists) throw new HttpError(409, "Vehicle already registered");
  return json({ vehicle: await db.vehicle.create({ data: { orgId: ctx.activeOrgId, ...input } }) }, 201);
});
