import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { db } from "@/lib/db";
import { getGenLayerConfig } from "@/config/genlayer";
import { WalletMismatchBanner, WalletProvider } from "@/components/wallet";
import { Sidebar } from "./sidebar";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/signin");
  if (!ctx.activeOrgId) redirect("/onboarding");
  const org = await db.organization.findUnique({ where: { id: ctx.activeOrgId } });
  if (!org?.onboardingDoneAt) redirect("/onboarding");
  const cfg = getGenLayerConfig();
  const role = ctx.memberships.find((m) => m.orgId === ctx.activeOrgId)?.role ?? "";
  return (
    <WalletProvider sessionWallet={ctx.wallet}>
      <div className="flex min-h-screen">
        <Sidebar orgName={org.name} role={role} wallet={ctx.wallet} network={cfg.network.label} contractConfigured={!!cfg.contractAddress} />
        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
            <WalletMismatchBanner />
            {children}
          </div>
        </main>
      </div>
    </WalletProvider>
  );
}
