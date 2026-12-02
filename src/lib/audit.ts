import { db } from "@/lib/db";
import type { AuditEventType, Prisma } from "@/generated/prisma/client";

export interface AuditInput {
  type: AuditEventType;
  orgId?: string | null;
  actorUserId?: string | null;
  actorWallet?: string | null;
  entityType: string;
  entityId: string;
  reference?: string | null;
  txHash?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/** Append an audit event. The table is append-only (DB trigger blocks UPDATE/DELETE). */
export async function recordAudit(input: AuditInput, tx: Prisma.TransactionClient | typeof db = db) {
  return tx.auditEvent.create({
    data: {
      type: input.type,
      orgId: input.orgId ?? null,
      actorUserId: input.actorUserId ?? null,
      actorWallet: input.actorWallet ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      reference: input.reference ?? null,
      txHash: input.txHash ?? null,
      metadata: input.metadata,
    },
  });
}
