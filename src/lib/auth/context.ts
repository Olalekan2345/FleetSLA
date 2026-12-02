import { db } from "@/lib/db";
import { readSession } from "./session";
import type { MemberRole } from "@/generated/prisma/client";

export interface AuthContext {
  userId: string;
  wallet: string; // lowercase
  displayName: string | null;
  memberships: { orgId: string; orgName: string; role: MemberRole; kind: string }[];
  orgIds: string[];
  /** Currently selected organization (first membership; switcher sets cookie later) */
  activeOrgId: string | null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await readSession();
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.sub },
    include: { memberships: { include: { org: true }, orderBy: { createdAt: "asc" } } },
  });
  if (!user || user.walletAddress !== session.wallet) return null;
  const memberships = user.memberships.map((m) => ({ orgId: m.orgId, orgName: m.org.name, role: m.role, kind: m.org.kind }));
  return {
    userId: user.id,
    wallet: user.walletAddress,
    displayName: user.displayName,
    memberships,
    orgIds: memberships.map((m) => m.orgId),
    activeOrgId: memberships[0]?.orgId ?? null,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new HttpError(401, "Sign in required");
  return ctx;
}

export async function requireOrg(): Promise<AuthContext & { activeOrgId: string }> {
  const ctx = await requireAuth();
  if (!ctx.activeOrgId) throw new HttpError(403, "Create or join an organization first");
  return ctx as AuthContext & { activeOrgId: string };
}

const WRITE_ROLES: MemberRole[] = ["ADMIN", "OPERATIONS_MANAGER", "FLEET_OPERATOR"];

export function canWrite(ctx: AuthContext, orgId: string): boolean {
  return ctx.memberships.some((m) => m.orgId === orgId && WRITE_ROLES.includes(m.role));
}

export function isAdmin(ctx: AuthContext, orgId: string): boolean {
  return ctx.memberships.some((m) => m.orgId === orgId && m.role === "ADMIN");
}
