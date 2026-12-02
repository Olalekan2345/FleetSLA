import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { storageStatus } from "@/lib/storage";
import { getGenLayerConfig } from "@/config/genlayer";
import { Logo } from "@/components/brand";
import { OnboardingFlow } from "./flow";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up FleetSLA" };

export default async function OnboardingPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/signin");
  const org = ctx.activeOrgId ? await db.organization.findUnique({ where: { id: ctx.activeOrgId } }) : null;
  if (org?.onboardingDoneAt) redirect("/overview");
  const cfg = getGenLayerConfig();
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-8 py-4">
        <Logo />
      </header>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold tracking-tight">Set up your workspace</h1>
        <p className="mt-1 text-sm text-slate-600">A few steps before you create your first agreement. Nothing is pre-filled — FleetSLA starts empty.</p>
        <OnboardingFlow
          wallet={ctx.wallet}
          org={org ? { id: org.id, name: org.name, kind: org.kind } : null}
          storage={storageStatus()}
          network={{ label: cfg.network.label, contractConfigured: !!cfg.contractAddress }}
        />
      </main>
    </div>
  );
}
