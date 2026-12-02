import { db } from "@/lib/db";
import { handler, json } from "@/lib/api";
import { HttpError, requireAuth } from "@/lib/auth/context";
import { checkTransaction } from "@/lib/chain/monitor";
import { uiPhase, UI_PHASE_LABEL } from "@/lib/chain/status";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const GET = handler(async (req: Request, { params }: { params: Promise<{ hash: string }> }) => {
  const ctx = await requireAuth();
  enforceRateLimit(req, "tx-poll", 120, 60_000, ctx.userId);
  const { hash } = await params;
  const t = await db.chainTransaction.findUnique({ where: { hash } });
  if (!t || !ctx.orgIds.includes(t.orgId)) throw new HttpError(404, "Unknown transaction");
  // Refresh from the network if the last check is stale.
  const stale = !t.lastCheckedAt || Date.now() - t.lastCheckedAt.getTime() > 3000;
  const current = stale && !t.effectsAppliedAt && t.executionResult !== "FAILED" ? await checkTransaction(hash) : t;
  const phase = uiPhase(current.status, current.executionResult);
  return json({
    hash: current.hash,
    method: current.method,
    network: current.network,
    status: current.status,
    statusName: current.statusName,
    executionResult: current.executionResult,
    executionDetail: current.executionDetail,
    effectsApplied: !!current.effectsAppliedAt,
    phase,
    phaseLabel: UI_PHASE_LABEL[phase],
    lastError: current.lastError,
  });
});
