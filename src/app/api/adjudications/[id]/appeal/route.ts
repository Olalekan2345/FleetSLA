import { z } from "zod";
import { db } from "@/lib/db";
import { handler, json, readJson } from "@/lib/api";
import { HttpError, requireOrg } from "@/lib/auth/context";
import { assertPartyWriter, getShipmentForUser } from "@/lib/tenancy";
import { recordAudit } from "@/lib/audit";

const body = z.object({ appealTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/) });

/**
 * Records a GenLayer protocol appeal that the user submitted from their wallet
 * (client.appealTransaction). FleetSLA does not implement its own appeal layer:
 * the appeal re-runs consensus on the original adjudication transaction.
 */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireOrg();
  const { id } = await params;
  const adj = await db.adjudication.findUnique({ where: { id } });
  if (!adj || !adj.txHash) throw new HttpError(404, "Adjudication not found");
  const s = await getShipmentForUser(ctx, adj.shipmentId);
  assertPartyWriter(ctx, s.sla);
  const { appealTxHash } = body.parse(await readJson(req));
  await db.adjudication.update({ where: { id }, data: { appealTxHash, appealStatus: "SUBMITTED" } });
  await recordAudit({ type: "APPEAL_SUBMITTED", orgId: ctx.activeOrgId, actorUserId: ctx.userId, actorWallet: ctx.wallet, entityType: "adjudication", entityId: id, txHash: appealTxHash, reference: adj.txHash });
  return json({ ok: true });
});
