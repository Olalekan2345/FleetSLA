import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2, MapPinCheck, Scale, Thermometer, Truck } from "lucide-react";
import { HeroScene, TruckSide } from "./art";
import { Parallax } from "./motion";
import { cn } from "@/lib/utils";

function FloatCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "absolute rounded-2xl bg-white/95 p-3 shadow-[0_24px_48px_-24px_rgba(8,26,51,0.45)] ring-1 ring-slate-200/80 backdrop-blur sm:p-3.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

function IconTile({ children, tone = "blue" }: { children: React.ReactNode; tone?: "blue" | "green" | "navy" }) {
  const tones = { blue: "bg-fs-blue/10 text-fs-blue", green: "bg-fs-green/12 text-fs-green", navy: "bg-fs-navy text-white" };
  return <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", tones[tone])}>{children}</div>;
}

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-gradient-to-b from-[#EAF2FE] via-fs-soft to-white pt-24 sm:pt-28 lg:pt-32">
      {/* soft route pattern behind the copy */}
      <svg className="pointer-events-none absolute -left-40 top-24 hidden h-[560px] w-[760px] text-fs-blue/10 lg:block" viewBox="0 0 760 560" aria-hidden="true">
        <path d="M0 420 C 160 300, 260 520, 420 380 S 640 160, 760 240" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 10" />
        <path d="M0 200 C 200 120, 300 300, 520 180" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 10" />
      </svg>

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-10 lg:pb-24">
        <div className="max-w-xl">
          <p className="fs-rise inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-fs-blue ring-1 ring-fs-blue/15">
            <span className="size-1.5 rounded-full bg-fs-blue" aria-hidden="true" />
            Intelligent Logistics Agreements
          </p>
          <h1 className="fs-rise mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.03em] text-fs-ink [animation-delay:80ms] sm:text-6xl lg:text-[4.1rem]">
            Know What Happened.
            <span className="block text-fs-blue">Know What It Means.</span>
          </h1>
          <p className="fs-rise mt-5 text-lg font-semibold text-fs-ink/85 [animation-delay:160ms] sm:text-xl">
            Turn real shipment evidence into trusted SLA decisions.
          </p>
          <p className="fs-rise mt-4 text-base leading-relaxed text-slate-600 [animation-delay:220ms] sm:text-[17px]">
            FleetSLA helps shippers and carriers create measurable transport agreements, monitor delivery performance, collect evidence, and resolve
            complex SLA conditions using GenLayer-powered intelligent adjudication.
          </p>
          <div className="fs-rise mt-8 flex flex-col gap-3 [animation-delay:300ms] sm:flex-row sm:items-center">
            <Link
              href="/slas/new"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-fs-blue px-7 py-4 text-base font-semibold text-white shadow-[0_14px_30px_-14px_rgba(22,119,255,0.95)] transition-colors hover:bg-[#0f66e6]"
            >
              Create an SLA
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-4 text-base font-semibold text-fs-ink ring-1 ring-slate-300 transition hover:ring-fs-ink/40"
            >
              See How It Works
            </a>
          </div>
          <p className="fs-rise mt-6 text-sm text-slate-500 [animation-delay:360ms]">Built for shippers, carriers, fleet operators, and logistics teams.</p>
        </div>

        {/* Visual: illustrated logistics scene with live-style status cards (illustrative, no data) */}
        <div className="fs-rise relative mx-auto mb-10 w-full max-w-[680px] [animation-delay:200ms] sm:mb-0">
          <div
            className="relative aspect-[6/5] overflow-hidden rounded-[28px] shadow-[0_40px_80px_-40px_rgba(8,26,51,0.55)] ring-1 ring-slate-200/70 sm:rounded-[36px]"
            role="img"
            aria-label="Illustration: a FleetSLA-branded truck on the road between a distribution centre and a container port, with status cards for an active shipment, a verified route, temperature within range, received evidence, a compliant SLA status and a completed GenLayer review."
          >
            <HeroScene />
            <Parallax factor={0.05} className="absolute inset-0">
              <svg viewBox="0 0 720 600" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <g transform="translate(178 484) scale(0.82)">
                  <TruckSide id="hero-truck" idle />
                </g>
              </svg>
            </Parallax>
          </div>

          <div aria-hidden="true">
            <FloatCard className="fs-float left-3 top-3 w-[184px] sm:left-5 sm:top-5 sm:w-[218px] xl:-left-8">
              <div className="flex items-center gap-2.5">
                <IconTile>
                  <Truck className="size-[18px]" />
                </IconTile>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-fs-ink">Shipment Active</div>
                  <div className="text-[11.5px] text-slate-500">In transit · on planned route</div>
                </div>
              </div>
            </FloatCard>

            <FloatCard className="fs-float-slow right-3 top-[34%] hidden w-[204px] sm:block xl:-right-6">
              <div className="flex items-center gap-2.5">
                <IconTile>
                  <Thermometer className="size-[18px]" />
                </IconTile>
                <div>
                  <div className="text-[13px] font-semibold text-fs-ink">Temperature</div>
                  <div className="text-[11.5px] text-slate-500">Within range · 2–8 °C</div>
                </div>
              </div>
              <svg viewBox="0 0 180 34" className="mt-2.5 h-8 w-full" aria-hidden="true">
                <rect x="0" y="6" width="180" height="22" rx="4" fill="#24A148" opacity="0.1" />
                <polyline points="0,18 20,16 40,20 60,14 80,17 100,13 120,19 140,15 160,17 180,15" fill="none" stroke="#1677FF" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </FloatCard>

            <div className="fs-float absolute left-[34%] top-[18%] hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-fs-ink shadow-lg ring-1 ring-slate-200 md:inline-flex [animation-delay:-2s]">
              <MapPinCheck className="size-3.5 text-fs-green" />
              Route Verified
            </div>

            <FloatCard className="fs-float-slow right-3 top-3 hidden w-[196px] sm:right-5 sm:top-5 md:block xl:-right-4">
              <div className="flex items-center gap-2.5">
                <IconTile>
                  <FileCheck2 className="size-[18px]" />
                </IconTile>
                <div>
                  <div className="text-[13px] font-semibold text-fs-ink">Evidence Received</div>
                  <div className="text-[11.5px] text-slate-500">GPS · sensor log · ePOD</div>
                </div>
              </div>
            </FloatCard>

            <FloatCard className="fs-float -bottom-9 left-3 right-3 sm:bottom-5 sm:left-auto sm:right-5 sm:w-[300px] xl:-right-8 [animation-delay:-4s]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <IconTile tone="green">
                    <CheckCircle2 className="size-[18px]" />
                  </IconTile>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">SLA Status</div>
                    <div className="text-[15px] font-bold tracking-wide text-fs-green">COMPLIANT</div>
                  </div>
                </div>
                <div className="h-9 w-px bg-slate-200" />
                <div className="flex items-center gap-2">
                  <IconTile tone="navy">
                    <Scale className="size-[17px]" />
                  </IconTile>
                  <div>
                    <div className="whitespace-nowrap text-[11px] font-medium text-slate-500">GenLayer Review</div>
                    <div className="text-[13px] font-semibold text-fs-ink">Completed</div>
                  </div>
                </div>
              </div>
            </FloatCard>
          </div>
        </div>
      </div>
    </section>
  );
}
