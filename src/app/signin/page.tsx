import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { SignInWithWallet, WalletProvider } from "@/components/wallet";
import { Logo } from "@/components/brand";
import { getGenLayerConfig } from "@/config/genlayer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function SignInPage() {
  const ctx = await getAuthContext();
  if (ctx) redirect(ctx.memberships.length ? "/overview" : "/onboarding");
  const cfg = getGenLayerConfig();
  return (
    <WalletProvider sessionWallet={null}>
      <div className="grid min-h-screen lg:grid-cols-2">
        <div className="hidden flex-col justify-between bg-navy-900 p-12 text-white lg:flex">
          <Link href="/" aria-label="FleetSLA home" className="self-start">
            <Logo inverted size="lg" />
          </Link>
          <div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">Transport agreements that can understand the evidence.</h1>
            <p className="mt-4 max-w-md text-navy-100">
              Define measurable service conditions, collect evidence from any fleet system, evaluate objective rules automatically, and resolve the
              judgment calls through independent validator consensus — with a full audit trail.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-navy-100">
              <li>• Deterministic rules are checked in code, never guessed.</li>
              <li>• Interpretive clauses are adjudicated by GenLayer validators that must independently agree.</li>
              <li>• Insufficient evidence is an allowed outcome — nothing is forced.</li>
            </ul>
          </div>
          <p className="text-xs text-navy-100/70">Network: {cfg.network.label}</p>
        </div>
        <div className="flex items-center justify-center p-8">
          <div className="w-full max-w-sm">
            <Link href="/" aria-label="FleetSLA home" className="mb-8 inline-block lg:hidden">
              <Logo size="md" />
            </Link>
            <h2 className="text-xl font-semibold text-slate-900">Sign in</h2>
            <p className="mb-6 mt-1 text-sm text-slate-600">Your wallet address is your identity as a party to transport agreements.</p>
            <SignInWithWallet />
          </div>
        </div>
      </div>
    </WalletProvider>
  );
}
