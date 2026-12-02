import { db } from "@/lib/db";
import { fmtDate, shortHash } from "@/lib/utils";
import { Mono } from "@/components/ui";

export async function AuditTimeline({ entities }: { entities: { type: string; id: string }[] }) {
  if (!entities.length) return null;
  const events = await db.auditEvent.findMany({
    where: { OR: entities.map((e) => ({ entityType: e.type, entityId: e.id })) },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  if (!events.length) return <p className="py-6 text-sm text-slate-500">No activity recorded yet.</p>;
  return (
    <ol className="relative ml-2 border-l border-slate-200">
      {events.map((e) => (
        <li key={e.id} className="mb-5 ml-5">
          <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-navy-600" />
          <div className="text-sm font-medium text-slate-900">{e.type}</div>
          <div className="text-xs text-slate-500">
            {fmtDate(e.createdAt)} · actor <Mono>{e.actorWallet?.startsWith("system:") ? "integration" : shortHash(e.actorWallet)}</Mono>
            {e.reference ? <> · {e.reference}</> : null}
            {e.txHash ? (
              <>
                {" "}
                · tx <Mono>{shortHash(e.txHash)}</Mono>
              </>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
