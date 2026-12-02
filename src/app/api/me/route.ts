import { handler, json } from "@/lib/api";
import { getAuthContext } from "@/lib/auth/context";

export const GET = handler(async () => {
  const ctx = await getAuthContext();
  if (!ctx) return json({ user: null });
  return json({ user: { id: ctx.userId, wallet: ctx.wallet, displayName: ctx.displayName }, memberships: ctx.memberships, activeOrgId: ctx.activeOrgId });
});
