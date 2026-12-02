import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { HttpError, type AuthContext } from "@/lib/auth/context";

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(["SHIPPER", "CARRIER", "SHIPPER_AND_CARRIER"]),
  role: z.enum(["ADMIN", "OPERATIONS_MANAGER", "FLEET_OPERATOR", "REVIEWER"]).default("ADMIN"),
  displayName: z.string().trim().max(120).optional(),
});

export async function createOrganization(ctx: Pick<AuthContext, "userId" | "wallet">, raw: unknown) {
  const input = createOrgSchema.parse(raw);
  // The creator of an organization is always its ADMIN; `role` describes their operational focus only
  // when joining an existing org (invitations are handled by addMember).
  const org = await db.$transaction(async (tx) => {
    const o = await tx.organization.create({ data: { name: input.name, kind: input.kind } });
    await tx.membership.create({ data: { userId: ctx.userId, orgId: o.id, role: "ADMIN" } });
    if (input.displayName) await tx.user.update({ where: { id: ctx.userId }, data: { displayName: input.displayName } });
    await recordAudit({ type: "ORG_CREATED", orgId: o.id, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "organization", entityId: o.id, reference: o.name }, tx);
    return o;
  });
  return org;
}

export const addMemberSchema = z.object({
  walletAddress: z
    .string()
    .trim()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .transform((s) => s.toLowerCase()),
  role: z.enum(["ADMIN", "OPERATIONS_MANAGER", "FLEET_OPERATOR", "REVIEWER"]),
});

export async function addMember(ctx: AuthContext, orgId: string, raw: unknown) {
  if (!ctx.memberships.some((m) => m.orgId === orgId && m.role === "ADMIN")) throw new HttpError(403, "Only organization admins can add members");
  const input = addMemberSchema.parse(raw);
  const user = await db.user.upsert({ where: { walletAddress: input.walletAddress }, create: { walletAddress: input.walletAddress }, update: {} });
  const m = await db.membership.upsert({
    where: { userId_orgId: { userId: user.id, orgId } },
    create: { userId: user.id, orgId, role: input.role },
    update: { role: input.role },
  });
  await recordAudit({ type: "MEMBER_ADDED", orgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "membership", entityId: m.id, reference: `${input.walletAddress} as ${input.role}` });
  return m;
}

export async function completeOnboarding(ctx: AuthContext, orgId: string, storageProvider: string) {
  if (!ctx.memberships.some((m) => m.orgId === orgId && m.role === "ADMIN")) throw new HttpError(403, "Only admins can configure the organization");
  return db.organization.update({ where: { id: orgId }, data: { storageProvider, storageConfigured: true, onboardingDoneAt: new Date() } });
}
