import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Check,
  CircleX,
  Clock,
  Construction,
  Cpu,
  Database,
  EyeOff,
  FileSignature,
  FileText,
  Fingerprint,
  Gauge,
  Globe,
  Images,
  LayoutDashboard,
  ListChecks,
  Lock,
  MapPin,
  Navigation,
  Network,
  Plug,
  Radio,
  Route,
  Scale,
  ScrollText,
  ShieldCheck,
  Thermometer,
  Truck,
  Users,
  Webhook,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";
import {
  ArtAdjudication,
  ArtProofOfDelivery,
  ArtRouteCompliance,
  ArtShipmentRoute,
  ArtSlaDocument,
  ArtTelemetry,
  CtaBackdrop,
  SceneColdChain,
  SceneContractLogistics,
  SceneHighValue,
  SceneLastMile,
  ScenePort,
  SceneRoadFreight,
} from "./art";
import { OperationsVideo } from "./motion";

/* ───────────────────────── shared ───────────────────────── */

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return <p className={cn("text-[12px] font-bold uppercase tracking-[0.18em]", dark ? "text-fs-sky" : "text-fs-blue")}>{children}</p>;
}

function Heading({
  eyebrow,
  title,
  sub,
  dark = false,
  center = false,
  className,
}: {
  eyebrow: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  dark?: boolean;
  center?: boolean;
  className?: string;
}) {
  return (
    <div data-reveal className={cn(center ? "mx-auto max-w-3xl text-center" : "max-w-3xl", className)}>
      <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
      <h2 className={cn("mt-4 text-3xl font-extrabold leading-[1.12] tracking-[-0.025em] sm:text-[2.6rem]", dark ? "text-white" : "text-fs-ink")}>{title}</h2>
      {sub && <p className={cn("mt-4 text-lg leading-relaxed", dark ? "text-slate-300" : "text-slate-600")}>{sub}</p>}
    </div>
  );
}

const wrap = "mx-auto max-w-7xl px-5 sm:px-8";

function ExampleBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[12px] font-semibold text-amber-800 ring-1 ring-amber-200", className)}>
      <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
      Example workflow
    </span>
  );
}

/* ───────────────────────── 7. trust strip ───────────────────────── */

export function TrustStrip() {
  const items = [
    { icon: Truck, label: "Real Trip Evidence" },
    { icon: ListChecks, label: "Measurable SLA Conditions" },
    { icon: Scale, label: "GenLayer Adjudication" },
    { icon: ScrollText, label: "Auditable Decisions" },
    { icon: Lock, label: "Secure Evidence Records" },
  ];
  return (
    <section aria-label="Capabilities" className="border-y border-slate-200/80 bg-white">
      <ul className={cn(wrap, "grid grid-cols-2 gap-x-6 gap-y-5 py-7 sm:grid-cols-3 lg:grid-cols-5")}>
        {items.map(({ icon: Icon, label }, i) => (
          <li key={label} data-reveal data-delay={String(Math.min(i, 3))} className={cn("flex items-center gap-3", i === 4 && "col-span-2 sm:col-span-1")}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-fs-soft text-fs-blue ring-1 ring-slate-200">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-[14px] font-semibold leading-tight text-fs-ink">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ───────────────────────── 8. problem ───────────────────────── */

export function Problem() {
  const story = [
    { icon: Clock, text: "A truck arrives late." },
    { icon: Route, text: "GPS shows a route deviation." },
    { icon: Construction, text: "The carrier says the road was closed." },
    { icon: FileText, text: "The shipper says the SLA was breached." },
  ];
  return (
    <section id="why" className="bg-white py-20 sm:py-28">
      <div className={cn(wrap, "grid items-center gap-12 lg:grid-cols-2 lg:gap-16")}>
        <div data-reveal className="relative order-2 lg:order-1">
          <div className="relative mx-auto aspect-[592/760] max-h-[640px] overflow-hidden rounded-[28px] bg-fs-soft shadow-[0_40px_80px_-40px_rgba(8,26,51,0.5)] ring-1 ring-slate-200">
            <OperationsVideo
              src="/landing/operations.mp4"
              poster="/landing/operations-poster.webp"
              label="Footage of a container yard: forklifts and conveyors moving goods between a distribution warehouse and container stacks."
            />
          </div>
          <div className="absolute -bottom-5 left-5 right-5 rounded-2xl bg-fs-navy p-4 text-white shadow-xl sm:left-auto sm:right-8 sm:w-[300px]">
            <p className="text-[13px] leading-snug text-slate-300">
              Every handover in a yard like this creates a record — scans, timestamps, sensor logs, photos.
            </p>
            <p className="mt-2 text-[14px] font-semibold">The records exist. Agreement on what they mean often doesn&apos;t.</p>
          </div>
        </div>

        <div className="order-1 lg:order-2">
          <Heading
            eyebrow="Why FleetSLA?"
            title="Logistics disputes rarely start because nobody has data."
            sub="They start because people disagree about what the data means."
          />
          <ol data-reveal data-delay="1" className="mt-10 space-y-3">
            {story.map(({ icon: Icon, text }, i) => (
              <li key={text} className="flex items-center gap-4 rounded-2xl bg-fs-soft px-4 py-3.5 ring-1 ring-slate-200/70">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-fs-navy2 shadow-sm ring-1 ring-slate-200">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-[16px] font-medium text-fs-ink">{text}</span>
                <span className="ml-auto text-xs font-semibold tabular-nums text-slate-400">0{i + 1}</span>
              </li>
            ))}
          </ol>
          <p data-reveal data-delay="2" className="mt-6 text-2xl font-extrabold tracking-tight text-fs-ink">
            Who decides?
          </p>
          <p data-reveal data-delay="3" className="mt-3 border-l-4 border-fs-blue pl-4 text-lg leading-relaxed text-slate-700">
            FleetSLA combines operational evidence with intelligent adjudication to make that decision{" "}
            <strong className="font-semibold text-fs-ink">transparent and auditable</strong>.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 9. how it works ───────────────────────── */

export function HowItWorks() {
  const steps = [
    { n: "01", t: "Define", d: "Create measurable service-level conditions between shipper and carrier.", icon: FileSignature },
    { n: "02", t: "Monitor", d: "Collect evidence from deliveries, telemetry, GPS, documents, sensors, and operational systems.", icon: Radio },
    {
      n: "03",
      t: "Evaluate",
      d: "FleetSLA automatically evaluates deterministic conditions such as delivery time, temperature, and geofence compliance.",
      icon: Gauge,
    },
    {
      n: "04",
      t: "Adjudicate",
      d: "When a condition requires judgment, GenLayer evaluates the agreement and evidence through decentralized intelligent consensus.",
      icon: Scale,
    },
  ];
  return (
    <section id="how-it-works" className="relative overflow-hidden bg-fs-soft py-20 sm:py-28">
      <div className={wrap}>
        <Heading
          center
          eyebrow="How FleetSLA works"
          title="From agreed terms to an auditable outcome."
          sub="Four stages, one record. Each shipment carries its SLA, its evidence and its decisions from pickup to settlement."
        />
        <div className="relative mt-16">
          {/* the route connecting the stages (desktop) */}
          <svg className="absolute left-0 right-0 top-[34px] hidden h-4 w-full lg:block" preserveAspectRatio="none" viewBox="0 0 1000 16" aria-hidden="true">
            <line x1="60" y1="8" x2="940" y2="8" stroke="#102A43" strokeOpacity="0.12" strokeWidth="14" strokeLinecap="round" />
            <line x1="60" y1="8" x2="940" y2="8" stroke="#1677FF" strokeWidth="2" strokeDasharray="12 12" className="fs-dash" />
          </svg>
          <ol className="relative grid gap-6 lg:grid-cols-4 lg:gap-6">
            {steps.map(({ n, t, d, icon: Icon }, i) => (
              <li key={n} data-reveal data-delay={String(i)} className="relative flex gap-5 lg:block">
                {/* vertical route (mobile) */}
                {i < steps.length - 1 && (
                  <span className="absolute left-[34px] top-[72px] h-[calc(100%-48px)] w-0.5 bg-[repeating-linear-gradient(to_bottom,#1677FF_0_8px,transparent_8px_16px)] lg:hidden" aria-hidden="true" />
                )}
                <div className="relative z-10 flex size-[70px] shrink-0 items-center justify-center rounded-full bg-white shadow-[0_12px_28px_-14px_rgba(8,26,51,0.5)] ring-1 ring-slate-200 lg:mx-auto">
                  <Icon className="size-7 text-fs-blue" aria-hidden="true" />
                  <span className="absolute -right-1 -top-1 rounded-full bg-fs-navy px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{n}</span>
                </div>
                <div className="flex-1 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 lg:mt-6 lg:p-6 lg:text-center">
                  <h3 className="text-[13px] font-extrabold uppercase tracking-[0.16em] text-fs-ink">{t}</h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 10. platform features ───────────────────────── */

export function Platform() {
  const card = "group relative overflow-hidden rounded-3xl ring-1 transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-34px_rgba(8,26,51,0.45)]";
  return (
    <section id="platform" className="bg-white py-20 sm:py-28">
      <div className={wrap}>
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <Heading
            eyebrow="The platform"
            title="Everything a transport agreement needs, connected to every shipment."
            sub="Agreements, journeys, telemetry and documents live in one place, so each SLA condition is checked against the evidence it depends on."
          />
          <Link href="/signin" data-reveal className="inline-flex shrink-0 items-center gap-2 text-[15px] font-semibold text-fs-blue hover:underline">
            Open the platform <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          <article data-reveal className={cn(card, "bg-fs-soft ring-slate-200 lg:col-span-2")}>
            <div className="grid h-full items-center gap-4 sm:grid-cols-[1fr_1.1fr]">
              <div className="p-7 sm:p-9">
                <h3 className="text-xl font-bold text-fs-ink">SLA Management</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">
                  Create structured transport agreements with measurable conditions. Both parties sign the same terms before anything is evaluated.
                </p>
              </div>
              <div className="h-52 px-4 pb-4 sm:h-full sm:min-h-64 sm:px-0 sm:pb-0 sm:pr-4">
                <ArtSlaDocument />
              </div>
            </div>
          </article>

          <article data-reveal data-delay="1" className={cn(card, "bg-white ring-slate-200")}>
            <div className="h-44 bg-gradient-to-b from-[#EEF4FB] to-white p-3">
              <ArtShipmentRoute />
            </div>
            <div className="p-7 pt-4">
              <h3 className="text-xl font-bold text-fs-ink">Shipment Monitoring</h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">Track the evidence connected to each shipment and SLA.</p>
            </div>
          </article>

          {[
            {
              t: "Route Compliance",
              d: "Compare actual journeys against approved routes and investigate justified deviations.",
              art: <ArtRouteCompliance />,
            },
            {
              t: "Telemetry Evidence",
              d: "Evaluate temperature, sensor readings, timestamps, and fleet telemetry.",
              art: <ArtTelemetry />,
            },
            {
              t: "Proof of Delivery",
              d: "Store and verify ePODs, delivery documents, images, and completion evidence.",
              art: <ArtProofOfDelivery />,
            },
          ].map((c, i) => (
            <article key={c.t} data-reveal data-delay={String(i)} className={cn(card, "bg-white ring-slate-200")}>
              <div className="h-44 p-3">{c.art}</div>
              <div className="p-7 pt-3">
                <h3 className="text-xl font-bold text-fs-ink">{c.t}</h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">{c.d}</p>
              </div>
            </article>
          ))}

          <article data-reveal className={cn(card, "bg-fs-navy ring-fs-navy lg:col-span-3")}>
            <div className="grid items-center gap-2 md:grid-cols-[1.2fr_1fr]">
              <div className="p-7 sm:p-10">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-fs-sky">
                  <Scale className="size-3.5" aria-hidden="true" /> Powered by GenLayer
                </span>
                <h3 className="mt-4 text-2xl font-bold text-white">Intelligent Adjudication</h3>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-300">
                  Use GenLayer when a contract condition requires interpretation rather than simple arithmetic. Independent validators evaluate the
                  clause and its evidence; if they do not agree, the result is not accepted.
                </p>
              </div>
              <div className="h-56 px-6 pb-6 md:h-64 md:pb-0">
                <ArtAdjudication />
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 11. logistics modes ───────────────────────── */

export function LogisticsModes() {
  const modes = [
    { t: "Road Freight", d: "Delivery windows, approved corridors and dwell times for full and part loads.", Scene: SceneRoadFreight },
    { t: "Cold Chain", d: "Temperature bands, excursion limits and probe logs evaluated against the agreed range.", Scene: SceneColdChain },
    { t: "Last-Mile Delivery", d: "Time slots, geofenced drop-offs, photos and signed ePODs for each stop.", Scene: SceneLastMile },
    { t: "Port & Container Logistics", d: "Gate-in and gate-out times, free-time terms and container handover records.", Scene: ScenePort },
    { t: "High-Value Cargo", d: "Seal integrity, approved stops and continuous tracking for sensitive loads.", Scene: SceneHighValue },
    { t: "Contract Logistics", d: "Recurring service levels between a shipper and its warehousing or transport partner.", Scene: SceneContractLogistics },
  ];
  return (
    <section id="solutions" className="bg-fs-soft py-20 sm:py-28">
      <div className={wrap}>
        <Heading
          eyebrow="Solutions"
          title="Built for the way freight actually moves."
          sub="FleetSLA's condition types — time, temperature, location, documents and judgment clauses — apply across these operations."
        />
        <p data-reveal className="mt-4 text-sm text-slate-500">These are supported use-case categories, not a list of customers.</p>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {modes.map(({ t, d, Scene }, i) => (
            <li
              key={t}
              data-reveal
              data-delay={String(i % 3)}
              className="group overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200 transition duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-34px_rgba(8,26,51,0.45)]"
            >
              <div className="aspect-[5/3] overflow-hidden">
                <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]">
                  <Scene />
                </div>
              </div>
              <div className="p-6">
                <h3 className="text-lg font-bold text-fs-ink">{t}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{d}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────────────────── 12. example workflow ───────────────────────── */

const STATUS = {
  PASS: "bg-fs-green/10 text-fs-green ring-fs-green/25",
  REVIEW: "bg-amber-50 text-amber-800 ring-amber-200",
} as const;

export function ExampleWorkflow() {
  const conditions: { name: string; detail: string; status: keyof typeof STATUS; label: string; icon: typeof Clock }[] = [
    { name: "Delivery deadline", detail: "Deterministic · delivery time", status: "PASS", label: "PASS", icon: Clock },
    { name: "Cargo temperature", detail: "Deterministic · sensor log", status: "PASS", label: "PASS", icon: Thermometer },
    { name: "Route compliance", detail: "Judgment clause · deviation", status: "REVIEW", label: "REVIEW REQUIRED", icon: Navigation },
    { name: "Proof of delivery", detail: "Deterministic · signed ePOD", status: "PASS", label: "PASS", icon: FileSignature },
  ];
  const evidence = [
    { icon: MapPin, t: "GPS route" },
    { icon: BadgeCheck, t: "Dispatch approval" },
    { icon: Construction, t: "Road advisory" },
    { icon: ScrollText, t: "SLA clause" },
  ];
  return (
    <section id="example" className="bg-white py-20 sm:py-28">
      <div className={wrap}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <Heading eyebrow="Real-world example" title="One trip. Multiple conditions. One auditable outcome." />
          <ExampleBadge className="hidden lg:inline-flex" />
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[1.05fr_1fr]">
          {/* journey card */}
          <div data-reveal className="overflow-hidden rounded-3xl bg-fs-soft ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <div className="text-[12px] font-medium uppercase tracking-wider text-slate-500">Example shipment</div>
                <div className="text-[15px] font-semibold text-fs-ink">Distribution centre → Regional depot</div>
              </div>
              <ExampleBadge />
            </div>
            <div className="relative h-56 sm:h-64">
              <svg viewBox="0 0 560 240" className="h-full w-full" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Example map: the approved corridor, the recorded GPS route, and a diversion around a road closure.">
                <rect width="560" height="240" fill="#EEF3F9" />
                <path d="M0 60 H560 M0 170 H560 M140 0 V240 M330 0 V240 M470 0 V240" stroke="#DFE7F1" strokeWidth="14" />
                <path d="M40 190 C 140 190, 170 110, 250 110 S 420 90, 520 50" fill="none" stroke="#1677FF" strokeOpacity="0.15" strokeWidth="30" strokeLinecap="round" />
                <path d="M40 190 C 140 190, 170 110, 240 110" fill="none" stroke="#102A43" strokeWidth="4" strokeLinecap="round" />
                <path d="M240 110 C 260 170, 330 188, 360 150 S 420 80, 520 50" fill="none" stroke="#D97706" strokeWidth="4" strokeLinecap="round" strokeDasharray="8 7" />
                <g transform="translate(300 106)">
                  <circle r="16" fill="#FFF7E6" stroke="#D97706" strokeWidth="2.5" />
                  <path d="M-7 0 H7" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
                </g>
                <circle cx="40" cy="190" r="9" fill="#fff" stroke="#1677FF" strokeWidth="4" />
                <circle cx="520" cy="50" r="9" fill="#fff" stroke="#24A148" strokeWidth="4" />
              </svg>
              <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 text-[11.5px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 ring-1 ring-slate-200">
                  <span className="h-1 w-4 rounded bg-fs-blue/30" aria-hidden="true" /> Approved corridor
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 ring-1 ring-slate-200">
                  <span className="h-1 w-4 rounded bg-amber-600" aria-hidden="true" /> Recorded diversion
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 ring-1 ring-slate-200">
                  <span className="size-2.5 rounded-full border-2 border-amber-600" aria-hidden="true" /> Road closure
                </span>
              </div>
            </div>
            <ul className="divide-y divide-slate-200 border-t border-slate-200 bg-white">
              {conditions.map(({ name, detail, status, label, icon: Icon }) => (
                <li key={name} className="flex items-center gap-3 px-6 py-3.5">
                  <Icon className="size-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold text-fs-ink">{name}</div>
                    <div className="text-[12.5px] text-slate-500">{detail}</div>
                  </div>
                  <span className={cn("ml-auto shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ring-1", STATUS[status])}>{label}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* adjudication steps */}
          <ol className="space-y-4">
            <li data-reveal data-delay="1" className="rounded-3xl bg-amber-50/70 p-6 ring-1 ring-amber-200">
              <div className="text-[12px] font-bold uppercase tracking-wider text-amber-800">Step 1 · Detected</div>
              <p className="mt-1.5 text-[16px] font-semibold text-fs-ink">Route deviation detected.</p>
              <p className="mt-1 text-[14px] text-slate-600">The recorded GPS route left the approved corridor between two checkpoints.</p>
            </li>
            <li data-reveal data-delay="1" className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500">Step 2 · Carrier explanation</div>
              <blockquote className="mt-1.5 text-[16px] font-semibold text-fs-ink">“Road closure required a diversion.”</blockquote>
            </li>
            <li data-reveal data-delay="2" className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <div className="text-[12px] font-bold uppercase tracking-wider text-slate-500">Step 3 · Available evidence</div>
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {evidence.map(({ icon: Icon, t }) => (
                  <li key={t} className="flex items-center gap-2 rounded-xl bg-fs-soft px-3 py-2.5 text-[14px] font-medium text-fs-ink ring-1 ring-slate-200/70">
                    <Icon className="size-4 text-fs-blue" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
            </li>
            <li data-reveal data-delay="3" className="relative overflow-hidden rounded-3xl bg-fs-navy p-6 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[12px] font-bold uppercase tracking-wider text-fs-sky">Step 4 · GenLayer Adjudication</div>
                <Scale className="size-5 text-fs-sky" aria-hidden="true" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="text-[13px] text-slate-300">Result</span>
                <span className="rounded-full bg-fs-green px-3 py-1 text-[13px] font-bold tracking-wide text-white">COMPLIANT</span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono text-[11.5px] text-slate-200">APPROVED_DEVIATION</span>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-200">
                <span className="text-slate-400">Reason: </span>Deviation satisfied the agreement&apos;s documented safety exception.
              </p>
              <p className="mt-3 text-[12.5px] text-slate-400">Validators re-evaluate the clause independently; the cited evidence is recorded with the decision.</p>
            </li>
          </ol>
        </div>
        <p className="mt-6 text-center text-[13px] text-slate-500">
          Illustrative example of the workflow. It is not data from a real shipment or customer.
        </p>
      </div>
    </section>
  );
}

/* ───────────────────────── 13. GenLayer ───────────────────────── */

export function GenLayerSection() {
  const measurable = [
    { icon: Clock, t: "Delivery time" },
    { icon: Thermometer, t: "Temperature" },
    { icon: Route, t: "Distance" },
    { icon: MapPin, t: "Location" },
    { icon: Gauge, t: "Sensor thresholds" },
  ];
  const judgment = [
    "Was the delay unavoidable?",
    "Was the route deviation justified?",
    "Was the submitted proof sufficient?",
    "Did the carrier meet the contractual exception?",
  ];
  const flow = [
    { t: "Condition + evidence", d: "The clause, the agreed terms and the cited evidence are packaged for review." },
    { t: "Independent evaluation", d: "Multiple validators evaluate the decision under the contract's rules." },
    { t: "Consensus", d: "The outcome is accepted only when validators agree. Insufficient evidence is a valid answer." },
    { t: "Auditable outcome", d: "Outcome, reason and cited evidence are recorded where both parties can review them." },
  ];
  return (
    <section id="genlayer" className="relative overflow-hidden bg-fs-navy py-20 text-white sm:py-28">
      <div className="pointer-events-none absolute inset-0 opacity-60 [background-image:radial-gradient(circle_at_85%_0%,rgba(22,119,255,0.35),transparent_45%),radial-gradient(circle_at_0%_100%,rgba(57,169,255,0.18),transparent_40%)]" aria-hidden="true" />
      <div className={cn(wrap, "relative")}>
        <Heading
          dark
          eyebrow="Powered by GenLayer"
          title="When software can measure what happened but cannot decide what it means."
          sub="FleetSLA sends judgment-based conditions and their evidence to GenLayer Intelligent Contracts. Multiple validators evaluate the decision under the contract's rules, creating an auditable outcome."
        />

        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          <div data-reveal className="rounded-3xl bg-white/[0.04] p-7 ring-1 ring-white/10 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold">Traditional software can easily determine</h3>
              <Cpu className="size-5 shrink-0 text-fs-sky" aria-hidden="true" />
            </div>
            <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {measurable.map(({ icon: Icon, t }) => (
                <li key={t} className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3.5 py-3 text-[15px] ring-1 ring-white/10">
                  <Icon className="size-[18px] text-fs-sky" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[13.5px] text-slate-400">
              <span className="font-semibold text-slate-200">Deterministic engine.</span> Evaluated in code, the same way every time.
            </p>
          </div>

          <div data-reveal data-delay="1" className="rounded-3xl bg-gradient-to-br from-fs-blue/25 to-fs-blue/5 p-7 ring-1 ring-fs-sky/30 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold">But some SLA conditions require interpretation</h3>
              <Scale className="size-5 shrink-0 text-fs-sky" aria-hidden="true" />
            </div>
            <ul className="mt-5 space-y-2.5">
              {judgment.map((q) => (
                <li key={q} className="rounded-xl bg-fs-navy/60 px-4 py-3 text-[15px] font-medium ring-1 ring-white/10">
                  {q}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[13.5px] text-slate-300">
              <span className="font-semibold text-white">GenLayer Intelligent Contract.</span> Evaluated by validator consensus.
            </p>
          </div>
        </div>

        <ol className="mt-5 grid gap-px overflow-hidden rounded-3xl bg-white/10 ring-1 ring-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {flow.map((s, i) => (
            <li key={s.t} data-reveal data-delay={String(i)} className="bg-fs-navy p-6">
              <div className="flex items-center gap-2 text-[12px] font-bold tabular-nums text-fs-sky">
                0{i + 1}
                {i < flow.length - 1 && <ArrowRight className="hidden size-3.5 lg:block" aria-hidden="true" />}
              </div>
              <h4 className="mt-2 text-[16px] font-semibold">{s.t}</h4>
              <p className="mt-1.5 text-[14px] leading-relaxed text-slate-400">{s.d}</p>
            </li>
          ))}
        </ol>

        <p data-reveal className="mt-14 text-center text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Deterministic when possible.
          <span className="block bg-gradient-to-r from-fs-sky to-fs-blue bg-clip-text text-transparent">Intelligent when necessary.</span>
        </p>
      </div>
    </section>
  );
}

/* ───────────────────────── 14. before / after ───────────────────────── */

export function BeforeAfter() {
  const without = ["Scattered evidence", "Email disputes", "Screenshots", "Manual review", "Unclear responsibility", "Slow payment decisions", "Subjective conclusions"];
  const withIt = ["Structured SLA", "Centralized evidence trail", "Automatic deterministic checks", "GenLayer adjudication", "Auditable decision history", "Clear settlement status"];
  return (
    <section className="bg-white py-20 sm:py-28">
      <div className={wrap}>
        <Heading center eyebrow="Before and after" title="From inbox arguments to a decision record." />
        <div className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-2">
          <div data-reveal className="rounded-3xl bg-slate-50 p-7 ring-1 ring-slate-200 sm:p-9">
            <h3 className="text-[13px] font-extrabold uppercase tracking-[0.16em] text-slate-500">Without FleetSLA</h3>
            <ul className="mt-6 space-y-3.5">
              {without.map((t) => (
                <li key={t} className="flex items-center gap-3 text-[16px] text-slate-600">
                  <CircleX className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal data-delay="1" className="rounded-3xl bg-white p-7 shadow-[0_30px_60px_-36px_rgba(22,119,255,0.6)] ring-2 ring-fs-blue/70 sm:p-9">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[13px] font-extrabold uppercase tracking-[0.16em] text-fs-blue">With FleetSLA</h3>
              <Logo size="sm" />
            </div>
            <ul className="mt-6 space-y-3.5">
              {withIt.map((t) => (
                <li key={t} className="flex items-center gap-3 text-[16px] font-medium text-fs-ink">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-fs-green">
                    <Check className="size-3.5 text-white" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 15. evidence ecosystem ───────────────────────── */

function FlowArrow() {
  return (
    <div className="flex items-center justify-center py-1 text-fs-blue lg:px-1 lg:py-0" aria-hidden="true">
      <ArrowDown className="size-6 lg:hidden" />
      <ArrowRight className="hidden size-6 lg:block" />
    </div>
  );
}

export function EvidenceEcosystem() {
  const sources = [
    { icon: Navigation, t: "GPS & Telematics" },
    { icon: Thermometer, t: "Temperature Sensors" },
    { icon: Truck, t: "Fleet Systems" },
    { icon: FileSignature, t: "ePOD" },
    { icon: FileText, t: "Documents" },
    { icon: Images, t: "Images" },
    { icon: Webhook, t: "Operational APIs" },
    { icon: Globe, t: "Web Evidence" },
    { icon: ScrollText, t: "Dispatch Records" },
  ];
  return (
    <section id="evidence" className="bg-fs-soft py-20 sm:py-28">
      <div className={wrap}>
        <Heading
          center
          eyebrow="Evidence ecosystem"
          title="Bring the evidence you already use."
          sub="Connect existing systems through CSV import, REST polling, signed webhooks or manual upload. Every record is fingerprinted and classified before it is used."
        />
        <div data-reveal className="mt-14 grid items-stretch gap-3 lg:grid-cols-[1.35fr_auto_1fr_auto_1fr_auto_0.8fr]">
          <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200">
            <div className="mb-3 text-[12px] font-bold uppercase tracking-wider text-slate-500">Sources</div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {sources.map(({ icon: Icon, t }) => (
                <li key={t} className="flex items-center gap-2 rounded-xl bg-fs-soft px-2.5 py-2.5 text-[13px] font-medium leading-tight text-fs-ink ring-1 ring-slate-200/70">
                  <Icon className="size-4 shrink-0 text-fs-blue" aria-hidden="true" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <FlowArrow />
          <div className="flex flex-col justify-center rounded-3xl bg-fs-navy p-6 text-white">
            <Database className="size-6 text-fs-sky" aria-hidden="true" />
            <div className="mt-3 text-[13px] font-extrabold uppercase tracking-[0.14em]">FleetSLA Evidence Layer</div>
            <ul className="mt-3 space-y-1.5 text-[13.5px] text-slate-300">
              <li>SHA-256 fingerprint per record</li>
              <li>Public, hash-only or private off-chain</li>
              <li>Locked once both parties seal it</li>
            </ul>
          </div>
          <FlowArrow />
          <div className="flex flex-col gap-3">
            <div className="flex-1 rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <Cpu className="size-5 text-fs-blue" aria-hidden="true" />
              <div className="mt-2 text-[15px] font-bold text-fs-ink">Deterministic Engine</div>
              <p className="mt-1 text-[13.5px] text-slate-600">Times, temperatures, geofences, thresholds.</p>
            </div>
            <div className="text-center text-[12px] font-semibold uppercase tracking-wider text-slate-400">or</div>
            <div className="flex-1 rounded-3xl bg-white p-5 ring-2 ring-fs-blue/60">
              <Scale className="size-5 text-fs-blue" aria-hidden="true" />
              <div className="mt-2 text-[15px] font-bold text-fs-ink">GenLayer Adjudication</div>
              <p className="mt-1 text-[13.5px] text-slate-600">Clauses that need interpretation.</p>
            </div>
          </div>
          <FlowArrow />
          <div className="flex flex-col justify-center rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200">
            <ShieldCheck className="mx-auto size-8 text-fs-green" aria-hidden="true" />
            <div className="mt-3 text-[15px] font-bold text-fs-ink">SLA Decision</div>
            <p className="mt-1.5 text-[12.5px] leading-snug text-slate-500">Compliant · Breach · Insufficient evidence</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 16. control tower ───────────────────────── */

export function ControlTower() {
  const nav = ["Overview", "SLAs", "Shipments", "Evidence", "Adjudications", "Disputes", "Integrations"];
  const tiles = ["Active Shipments", "SLAs", "Evidence", "Adjudications", "Disputes", "Compliance"];
  return (
    <section id="control-tower" className="overflow-hidden bg-white py-20 sm:py-28">
      <div className={wrap}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <Heading
            eyebrow="Control tower"
            title="One operational view of every agreement in motion."
            sub="Shipments, SLAs, evidence, adjudications and disputes for your organization, scoped so each party only sees what it is party to."
          />
          <span className="self-start rounded-full bg-fs-soft px-3 py-1 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200 lg:self-auto">
            Interface preview · empty workspace
          </span>
        </div>

        <div data-reveal className="mt-12 overflow-hidden rounded-[22px] bg-white shadow-[0_50px_100px_-50px_rgba(8,26,51,0.6)] ring-1 ring-slate-300/80">
          <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex gap-1.5" aria-hidden="true">
              <span className="size-3 rounded-full bg-slate-300" />
              <span className="size-3 rounded-full bg-slate-300" />
              <span className="size-3 rounded-full bg-slate-300" />
            </div>
            <div className="mx-auto flex w-full max-w-md items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-[12.5px] text-slate-500 ring-1 ring-slate-200">
              <Lock className="size-3" aria-hidden="true" /> FleetSLA · Overview
            </div>
          </div>
          <div className="flex min-h-[460px]">
            <aside className="hidden w-52 shrink-0 bg-fs-navy p-4 md:block" aria-hidden="true">
              <Logo inverted size="sm" />
              <ul className="mt-6 space-y-1">
                {nav.map((n, i) => (
                  <li key={n} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px]", i === 0 ? "bg-white/10 font-semibold text-white" : "text-slate-400")}>
                    {i === 0 ? <LayoutDashboard className="size-4" /> : <span className="size-4 rounded bg-white/10" />}
                    {n}
                  </li>
                ))}
              </ul>
            </aside>
            <div className="min-w-0 flex-1 bg-fs-soft p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[18px] font-bold text-fs-ink">Overview</div>
                  <div className="text-[12.5px] text-slate-500">Nothing is pre-filled. Figures appear as your shipments generate evidence.</div>
                </div>
                <span className="hidden rounded-lg bg-fs-blue px-3 py-2 text-[12.5px] font-semibold text-white sm:inline-block">New SLA</span>
              </div>
              <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {tiles.map((t) => (
                  <li key={t} className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
                    <div className="text-[11.5px] font-medium text-slate-500">{t}</div>
                    <div className="mt-1.5 text-2xl font-bold text-slate-300">—</div>
                    <div className="mt-1 text-[11px] text-slate-400">No data yet</div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
                <div className="rounded-xl bg-white ring-1 ring-slate-200">
                  <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-3 border-b border-slate-100 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
                    <span>Shipment</span>
                    <span>Status</span>
                    <span>Evidence</span>
                    <span className="hidden sm:block">Outcome</span>
                  </div>
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <Truck className="size-8 text-slate-300" aria-hidden="true" />
                    <div className="mt-3 text-[14px] font-semibold text-fs-ink">No shipments yet</div>
                    <div className="mt-1 max-w-xs text-[12.5px] text-slate-500">Shipments appear here once a carrier accepts an SLA and a trip is recorded.</div>
                  </div>
                </div>
                <div className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
                  <div className="text-[13px] font-semibold text-fs-ink">Compliance</div>
                  <svg viewBox="0 0 240 110" className="mt-3 h-28 w-full" aria-hidden="true">
                    {[20, 50, 80].map((y) => (
                      <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 4" />
                    ))}
                    <line x1="0" x2="240" y1="105" y2="105" stroke="#CBD5E1" />
                  </svg>
                  <div className="text-[12px] text-slate-500">Appears after the first shipment is finalized.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 17. roles ───────────────────────── */

export function Roles() {
  const roles = [
    {
      t: "For Shippers",
      icon: ShieldCheck,
      accent: "from-fs-blue/15",
      points: ["Know whether transport obligations were actually satisfied.", "Reduce subjective carrier disputes.", "Maintain auditable evidence."],
    },
    {
      t: "For Carriers",
      icon: Truck,
      accent: "from-fs-sky/20",
      points: ["Protect against unfair penalties.", "Submit evidence for operational exceptions.", "Prove compliance."],
    },
    {
      t: "For Fleet Operators",
      icon: Network,
      accent: "from-fs-green/15",
      points: ["Connect journeys, drivers, vehicles, evidence, and SLA conditions in one workflow."],
    },
  ];
  return (
    <section id="roles" className="bg-fs-soft py-20 sm:py-28">
      <div className={wrap}>
        <Heading center eyebrow="Who it's for" title="One agreement. Every party sees the same record." />
        <ul className="mt-12 grid gap-5 lg:grid-cols-3">
          {roles.map(({ t, icon: Icon, accent, points }, i) => (
            <li key={t} data-reveal data-delay={String(i)} className={cn("rounded-3xl bg-gradient-to-b to-white to-45% p-8 ring-1 ring-slate-200 sm:p-9", accent)}>
              <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-fs-blue shadow-sm ring-1 ring-slate-200">
                <Icon className="size-7" aria-hidden="true" />
              </span>
              <h3 className="mt-6 text-2xl font-bold text-fs-ink">{t}</h3>
              <ul className="mt-5 space-y-3">
                {points.map((p) => (
                  <li key={p} className="flex gap-3 text-[16px] leading-relaxed text-slate-700">
                    <Check className="mt-1 size-4 shrink-0 text-fs-green" strokeWidth={3} aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────────────────── 18. trust / governance ───────────────────────── */

export function Governance() {
  const items = [
    { icon: Fingerprint, t: "Evidence Integrity", d: "Evidence references can be cryptographically linked to the SLA decision." },
    { icon: ListChecks, t: "Transparent Rules", d: "Conditions are defined before evaluation." },
    { icon: ScrollText, t: "Auditable Decisions", d: "Review what evidence produced a result." },
    { icon: Users, t: "No Blind AI Decisions", d: "GenLayer validator consensus evaluates judgment-based conditions." },
    { icon: EyeOff, t: "Privacy Conscious", d: "Sensitive operational data remains off-chain where appropriate." },
  ];
  return (
    <section id="trust" className="bg-white py-20 sm:py-28">
      <div className={wrap}>
        <Heading eyebrow="Trust & governance" title="Decisions backed by evidence." />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {items.map(({ icon: Icon, t, d }, i) => (
            <li key={t} data-reveal data-delay={String(Math.min(i, 3))} className="rounded-3xl bg-fs-soft p-6 ring-1 ring-slate-200/80 transition hover:bg-white hover:shadow-[0_24px_48px_-30px_rgba(8,26,51,0.4)]">
              <Icon className="size-6 text-fs-blue" aria-hidden="true" />
              <h3 className="mt-4 text-[16px] font-bold text-fs-ink">{t}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate-600">{d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ───────────────────────── 19. final CTA ───────────────────────── */

export function FinalCta() {
  return (
    <section className="bg-white px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="relative overflow-hidden rounded-[32px] bg-fs-navy px-6 py-20 text-white sm:px-12 sm:py-28">
        <CtaBackdrop />
        <div className="relative mx-auto max-w-3xl text-center">
          <h2 data-reveal className="text-3xl font-extrabold leading-[1.1] tracking-[-0.025em] sm:text-5xl">
            Turn logistics agreements into intelligent agreements.
          </h2>
          <p data-reveal data-delay="1" className="mt-6 text-lg leading-relaxed text-slate-300 sm:text-xl">
            Define the SLA.
            <br />
            Collect the evidence.
            <br />
            Let FleetSLA help determine the outcome.
          </p>
          <div data-reveal data-delay="2" className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/slas/new"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-fs-blue px-7 py-4 text-base font-semibold text-white shadow-[0_14px_30px_-12px_rgba(22,119,255,0.9)] transition-colors hover:bg-[#2a85ff]"
            >
              Create Your First SLA <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a href="#platform" className="inline-flex items-center justify-center rounded-full bg-fs-navy/70 px-7 py-4 text-base font-semibold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/10">
              Explore the Platform
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── 20. footer ───────────────────────── */

export function SiteFooter() {
  const cols: { h: string; links: { t: string; href: string; external?: boolean }[] }[] = [
    {
      h: "Platform",
      links: [
        { t: "SLA Management", href: "/slas" },
        { t: "Shipments", href: "/shipments" },
        { t: "Evidence", href: "/evidence" },
        { t: "Adjudications", href: "/adjudications" },
      ],
    },
    {
      h: "Solutions",
      links: [
        { t: "Shippers", href: "#roles" },
        { t: "Carriers", href: "#roles" },
        { t: "Fleet Operators", href: "#roles" },
        { t: "Cold Chain", href: "#solutions" },
      ],
    },
    {
      h: "Resources",
      links: [
        { t: "How It Works", href: "#how-it-works" },
        { t: "Example Workflow", href: "#example" },
        { t: "GenLayer Documentation", href: "https://docs.genlayer.com", external: true },
        { t: "Security", href: "#trust" },
      ],
    },
    {
      h: "Company",
      links: [
        { t: "About", href: "#why" },
        { t: "Sign In", href: "/signin" },
      ],
    },
  ];
  return (
    <footer id="resources" className="bg-white">
      <div className={cn(wrap, "grid gap-12 py-16 lg:grid-cols-[1.3fr_2fr]")}>
        <div>
          <Logo size="lg" />
          <p className="mt-3 text-[15px] font-medium text-slate-600">Intelligent Logistics Agreements</p>
          <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-slate-500">
            Transport agreements, operational evidence and SLA decisions in one auditable record. Judgment clauses are adjudicated on GenLayer.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {cols.map((c) => (
            <div key={c.h}>
              <h3 className="text-[13px] font-bold uppercase tracking-wider text-fs-ink">{c.h}</h3>
              <ul className="mt-4 space-y-2.5">
                {c.links.map((l) => (
                  <li key={l.t}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-[14.5px] text-slate-600 hover:text-fs-blue">
                        {l.t}
                      </a>
                    ) : l.href.startsWith("#") ? (
                      <a href={l.href} className="text-[14.5px] text-slate-600 hover:text-fs-blue">
                        {l.t}
                      </a>
                    ) : (
                      <Link href={l.href} className="text-[14.5px] text-slate-600 hover:text-fs-blue">
                        {l.t}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-slate-200">
        <div className={cn(wrap, "flex flex-col gap-3 py-6 text-[13px] text-slate-500 sm:flex-row sm:items-center sm:justify-between")}>
          <span>© {new Date().getFullYear()} FleetSLA</span>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="#trust" className="hover:text-fs-blue">
              Security
            </a>
            <a href="#trust" className="hover:text-fs-blue">
              Data &amp; privacy
            </a>
            <span className="inline-flex items-center gap-1.5">
              <Plug className="size-3.5" aria-hidden="true" /> Adjudication on GenLayer
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

