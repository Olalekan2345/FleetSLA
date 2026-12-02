/**
 * Background worker: tracks submitted GenLayer transactions, applies business
 * effects after verified execution success, and periodically re-syncs entities
 * from contract state (chain wins on conflict).
 *
 *   npm run chain:sync            # loop forever
 *   npm run chain:sync -- --once  # single pass (cron / CI)
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { processPending } from "@/lib/chain/monitor";
import { syncShipment, syncSla } from "@/lib/chain/sync";

const once = process.argv.includes("--once");
const INTERVAL_MS = Number(process.env.CHAIN_SYNC_INTERVAL_MS ?? 5000);
const RESYNC_EVERY = 12; // passes between full entity re-syncs

async function resyncOpenEntities() {
  const slas = await db.sla.findMany({ where: { status: { in: ["PROPOSED", "ACTIVE"] } }, select: { id: true }, take: 200 });
  for (const s of slas) await syncSla(s.id).catch((e) => console.warn(`[sync] sla ${s.id}:`, String(e).slice(0, 200)));
  const shipments = await db.shipment.findMany({ where: { status: { in: ["CREATED", "IN_TRANSIT", "DELIVERED", "EVIDENCE_LOCKED", "FINALIZED", "DISPUTED"] } }, select: { id: true }, take: 500 });
  for (const s of shipments) await syncShipment(s.id).catch((e) => console.warn(`[sync] shipment ${s.id}:`, String(e).slice(0, 200)));
}

async function main() {
  let pass = 0;
  for (;;) {
    const n = await processPending().catch((e) => {
      console.error("[monitor]", e);
      return 0;
    });
    if (n) console.log(`[monitor] checked ${n} pending transaction(s)`);
    if (pass % RESYNC_EVERY === 0) await resyncOpenEntities();
    pass++;
    if (once) break;
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
