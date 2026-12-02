import type { Metadata } from "next";
import { SiteHeader } from "@/components/landing/site-header";
import { Hero } from "@/components/landing/hero";
import { RevealObserver } from "@/components/landing/motion";
import {
  BeforeAfter,
  ControlTower,
  EvidenceEcosystem,
  ExampleWorkflow,
  FinalCta,
  GenLayerSection,
  Governance,
  HowItWorks,
  LogisticsModes,
  Platform,
  Problem,
  Roles,
  SiteFooter,
  TrustStrip,
} from "@/components/landing/sections";

export const metadata: Metadata = {
  title: { absolute: "FleetSLA — Intelligent Logistics Agreements" },
  description:
    "Create measurable transport agreements, monitor shipments with real operational evidence, and use GenLayer-powered adjudication when the outcome requires judgment.",
};

/**
 * Public homepage. Static: it reads no session and shows no account data.
 * Signed-in users reach their workspace through /signin, which redirects them.
 */
export default function Home() {
  return (
    <div className="landing bg-white text-fs-ink">
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-fs-navy px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <TrustStrip />
        <Problem />
        <HowItWorks />
        <Platform />
        <LogisticsModes />
        <ExampleWorkflow />
        <GenLayerSection />
        <BeforeAfter />
        <EvidenceEcosystem />
        <ControlTower />
        <Roles />
        <Governance />
        <FinalCta />
      </main>
      <SiteFooter />
      <RevealObserver />
    </div>
  );
}
