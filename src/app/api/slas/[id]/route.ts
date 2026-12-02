import { handler, json } from "@/lib/api";
import { requireAuth } from "@/lib/auth/context";
import { getSlaForUser } from "@/lib/tenancy";
import { syncSla } from "@/lib/chain/sync";

export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await requireAuth();
  const { id } = await params;
  await getSlaForUser(ctx, id); // tenancy check before any chain read
  if (new URL(req.url).searchParams.get("sync") === "1") await syncSla(id).catch(() => null);
  return json({ sla: await getSlaForUser(ctx, id) });
});
