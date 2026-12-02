/**
 * Landing-page illustrations, drawn as inline SVG in the FleetSLA palette.
 * No stock photography is used; every scene here is original artwork.
 */

const NAVY = "#081A33";
const NAVY2 = "#102A43";
const BLUE = "#1677FF";
const SKY = "#39A9FF";
const GREEN = "#24A148";

/** Optimised (next/image) URL for the wordmark, for use inside SVG <image>. */
const WORDMARK_SRC = "/_next/image?url=%2Fbrand%2Ffleetsla-wordmark.png&w=640&q=75";

/**
 * Side-view tractor-trailer facing right. Local coordinates: x 0…425, ground at y = 0.
 * Place it with a transform, e.g. `translate(140 493)`.
 */
export function TruckSide({
  id,
  brand = true,
  reefer = false,
  cab = NAVY2,
  trailer = "#FFFFFF",
  idle = false,
}: {
  id: string;
  brand?: boolean;
  reefer?: boolean;
  cab?: string;
  trailer?: string;
  idle?: boolean;
}) {
  const wheels = [48, 98, 262, 310, 385];
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-trl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={trailer} />
          <stop offset="1" stopColor="#E3EAF3" />
        </linearGradient>
        <linearGradient id={`${id}-cab`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={cab} />
          <stop offset="1" stopColor={NAVY} />
        </linearGradient>
        <linearGradient id={`${id}-win`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#BFE3FF" />
          <stop offset="1" stopColor={SKY} />
        </linearGradient>
        <filter id={`${id}-sh`} x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <ellipse cx="212" cy="2" rx="232" ry="10" fill={NAVY} opacity="0.28" filter={`url(#${id}-sh)`} />
      <g className={idle ? "fs-idle" : undefined}>
        {/* trailer */}
        <rect x="0" y="-197" width="282" height="168" rx="7" fill={`url(#${id}-trl)`} stroke="#C5D3E5" strokeWidth="1.5" />
        <rect x="0" y="-53" width="282" height="9" fill={BLUE} />
        <rect x="0" y="-44" width="282" height="4" fill={SKY} opacity="0.7" />
        {[70, 140, 210].map((x) => (
          <line key={x} x1={x} y1="-190" x2={x} y2="-60" stroke="#DCE5F0" strokeWidth="1.2" />
        ))}
        {brand && <image href={WORDMARK_SRC} x="30" y="-158" width="222" height="61" preserveAspectRatio="xMidYMid meet" />}
        {reefer && (
          <g>
            <rect x="252" y="-188" width="26" height="54" rx="4" fill="#D7E2EF" stroke="#B7C7DB" />
            {[0, 1, 2, 3].map((i) => (
              <line key={i} x1="257" x2="273" y1={-178 + i * 11} y2={-178 + i * 11} stroke="#9FB3CB" strokeWidth="2" />
            ))}
          </g>
        )}
        <rect x="10" y="-29" width="262" height="7" rx="2" fill="#22324A" />
        {/* tractor */}
        <path d="M296 -155 L300 -187 Q301 -195 310 -195 L360 -193 Q370 -192 374 -183 L384 -161 Z" fill="#0D2340" />
        <path d="M290 -27 L290 -141 Q290 -153 302 -155 L382 -161 Q396 -162 402 -151 L418 -95 Q421 -87 421 -77 L421 -27 Z" fill={`url(#${id}-cab)`} />
        <path d="M346 -147 L388 -151 Q395 -151 398 -143 L409 -105 L346 -105 Z" fill={`url(#${id}-win)`} />
        <path d="M352 -142 L372 -144 L360 -110 L352 -110 Z" fill="#FFFFFF" opacity="0.35" />
        <path d="M300 -146 L336 -149 L336 -105 L300 -105 Z" fill={`url(#${id}-win)`} opacity="0.75" />
        <line x1="340" y1="-150" x2="340" y2="-40" stroke="#06152A" strokeWidth="1.5" opacity="0.7" />
        <rect x="324" y="-96" width="11" height="3" rx="1.5" fill="#9FB3CB" />
        <path d="M290 -74 L421 -74" stroke={BLUE} strokeWidth="4" />
        <path d="M418 -138 l8 -2 l2 26 l-6 1 Z" fill="#06152A" />
        <rect x="412" y="-83" width="9" height="40" rx="1.5" fill="#06152A" />
        <rect x="406" y="-66" width="15" height="7" rx="2" fill="#FFE7A3" />
        <rect x="398" y="-41" width="27" height="14" rx="3" fill="#1B2E4B" />
        <rect x="340" y="-48" width="20" height="16" rx="3" fill="#C9D5E4" />
      </g>
      {wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy="-23" r="23" fill="#0E1828" />
          <circle cx={x} cy="-23" r="12" fill="#CFD8E3" />
          <circle cx={x} cy="-23" r="4.5" fill="#7D8EA5" />
        </g>
      ))}
    </g>
  );
}

/** Hero background: map grid, distribution centre, port, route, road. viewBox 0 0 720 600 */
export function HeroScene() {
  return (
    <svg viewBox="0 0 720 600" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D9E9FF" />
          <stop offset="0.62" stopColor="#F1F6FC" />
          <stop offset="1" stopColor="#E6EDF6" />
        </linearGradient>
        <pattern id="hs-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" fill="none" stroke={BLUE} strokeOpacity="0.08" />
        </pattern>
        <linearGradient id="hs-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24395A" />
          <stop offset="1" stopColor={NAVY} />
        </linearGradient>
        <linearGradient id="hs-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="hs-gridmask">
          <rect width="720" height="420" fill="url(#hs-fade)" />
        </mask>
      </defs>
      <rect width="720" height="600" fill="url(#hs-sky)" />
      <rect width="720" height="420" fill="url(#hs-grid)" mask="url(#hs-gridmask)" />

      {/* port on the horizon (right) */}
      <g opacity="0.95">
        <path d="M500 312 L716 312 L708 330 L510 330 Z" fill="#B7C8DE" />
        {[
          [512, 290, "#7FA3CF"], [538, 290, "#5E86BD"], [564, 290, "#A9C2E3"], [590, 290, "#5E86BD"], [616, 290, "#8FB1DA"],
          [525, 270, "#A9C2E3"], [551, 270, "#7FA3CF"], [577, 270, SKY], [603, 270, "#7FA3CF"],
          [640, 290, "#A9C2E3"], [666, 290, "#7FA3CF"], [653, 270, "#5E86BD"],
        ].map(([x, y, c], i) => (
          <rect key={i} x={x as number} y={y as number} width="24" height="19" rx="1.5" fill={c as string} />
        ))}
        {/* gantry cranes */}
        {[548, 640].map((x) => (
          <g key={x} stroke="#9DB2CD" strokeWidth="4" fill="none" strokeLinecap="round">
            <path d={`M${x} 312 L${x} 196 M${x + 34} 312 L${x + 34} 196 M${x - 30} 196 L${x + 78} 196 M${x} 230 L${x + 34} 230`} />
            <path d={`M${x + 52} 196 L${x + 52} 232`} strokeWidth="2" />
            <rect x={x + 44} y="232" width="16" height="10" fill="#9DB2CD" stroke="none" />
          </g>
        ))}
      </g>

      {/* distribution centre (left) */}
      <g>
        <path d="M34 238 L160 206 L286 238 Z" fill="#C9D7E8" />
        <rect x="40" y="236" width="240" height="96" fill="#FFFFFF" stroke="#C5D3E5" />
        <rect x="40" y="236" width="240" height="10" fill={NAVY2} opacity="0.9" />
        {[58, 112, 166, 220].map((x) => (
          <g key={x}>
            <rect x={x} y="268" width="42" height="64" fill="#E1E9F3" stroke="#C5D3E5" />
            {[0, 1, 2, 3, 4].map((i) => (
              <line key={i} x1={x} x2={x + 42} y1={276 + i * 11} y2={276 + i * 11} stroke="#C5D3E5" />
            ))}
          </g>
        ))}
        <rect x="130" y="250" width="60" height="10" rx="2" fill={BLUE} opacity="0.85" />
        <rect x="24" y="332" width="282" height="8" fill="#D5E0EC" />
      </g>

      {/* planned route between DC and port */}
      <path
        d="M160 250 C 230 120, 380 90, 470 150 S 600 210, 600 196"
        fill="none"
        stroke={BLUE}
        strokeOpacity="0.18"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        className="fs-draw"
        style={{ ["--fs-len" as string]: 560 }}
        d="M160 250 C 230 120, 380 90, 470 150 S 600 210, 600 196"
        fill="none"
        stroke={BLUE}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="560"
      />
      <g>
        <circle cx="160" cy="250" r="7" fill={BLUE} className="fs-pulse" />
        <circle cx="160" cy="250" r="7" fill="#fff" stroke={BLUE} strokeWidth="3" />
        <circle cx="600" cy="196" r="9" fill={GREEN} className="fs-pulse" />
        <circle cx="600" cy="196" r="7" fill="#fff" stroke={GREEN} strokeWidth="3" />
      </g>

      {/* road */}
      <path d="M0 440 C 240 420, 480 418, 720 404 L720 600 L0 600 Z" fill="url(#hs-road)" />
      <path d="M0 440 C 240 420, 480 418, 720 404" fill="none" stroke="#3B5478" strokeWidth="3" />
      <path
        className="fs-dash"
        d="M0 534 C 240 512, 480 508, 720 492"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="4"
        strokeDasharray="30 18"
      />
    </svg>
  );
}

/* ───────────────────────── feature-card illustrations ───────────────────────── */

const Frame = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <svg viewBox="0 0 320 180" className="h-full w-full" role="img" aria-label={label}>
    {children}
  </svg>
);

export function ArtSlaDocument() {
  const rows = ["Delivery by agreed window", "Cargo temperature 2–8 °C", "Approved route corridor", "Signed proof of delivery"];
  return (
    <Frame label="Illustration: an SLA document with four measurable conditions">
      <rect x="40" y="14" width="200" height="160" rx="10" fill="#fff" stroke="#D3DEEB" />
      <rect x="56" y="30" width="96" height="9" rx="4.5" fill={NAVY2} />
      <rect x="56" y="45" width="60" height="6" rx="3" fill="#C9D6E6" />
      {rows.map((r, i) => (
        <g key={r} transform={`translate(56 ${66 + i * 24})`}>
          <circle cx="7" cy="7" r="7" fill={i === 2 ? BLUE : GREEN} opacity="0.14" />
          <path d="M3.5 7.2 l2.4 2.4 l4.6 -5" stroke={i === 2 ? BLUE : GREEN} strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <text x="20" y="10.5" fontSize="9.5" fill="#33475E" fontFamily="inherit">
            {r}
          </text>
        </g>
      ))}
      <g transform="translate(214 120)">
        <rect width="92" height="46" rx="10" fill={NAVY} />
        <text x="12" y="19" fontSize="8.5" fill="#9DB8DA" fontFamily="inherit">
          Terms hash
        </text>
        <text x="12" y="34" fontSize="9.5" fill="#fff" fontFamily="inherit">
          Signed by both
        </text>
      </g>
    </Frame>
  );
}

export function ArtShipmentRoute() {
  return (
    <Frame label="Illustration: a shipment moving along its route between checkpoints">
      <rect x="10" y="10" width="300" height="160" rx="14" fill="#EEF4FB" />
      <path d="M10 70 H310 M10 120 H310 M90 10 V170 M200 10 V170" stroke="#DCE6F2" strokeWidth="6" />
      <path d="M40 140 C 90 140, 100 60, 160 70 S 250 40, 282 40" fill="none" stroke={BLUE} strokeWidth="3.5" strokeDasharray="7 6" strokeLinecap="round" className="fs-dash" />
      {[
        [40, 140, GREEN],
        [160, 70, BLUE],
        [282, 40, "#9FB3CB"],
      ].map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x as number} cy={y as number} r="9" fill="#fff" stroke={c as string} strokeWidth="3" />
        </g>
      ))}
      <g transform="translate(140 82)">
        <rect x="-26" y="10" width="78" height="26" rx="13" fill={NAVY} />
        <text x="-14" y="27" fontSize="10" fill="#fff" fontFamily="inherit">
          In transit
        </text>
      </g>
    </Frame>
  );
}

export function ArtRouteCompliance() {
  return (
    <Frame label="Illustration: the approved route corridor and a recorded GPS track with a diversion around a closure">
      <rect x="10" y="10" width="300" height="160" rx="14" fill="#F2F6FB" />
      <path d="M24 120 C 90 120, 120 80, 170 80 S 260 70, 300 60" fill="none" stroke={BLUE} strokeOpacity="0.16" strokeWidth="26" strokeLinecap="round" />
      <path d="M24 120 C 90 120, 120 80, 150 80" fill="none" stroke={NAVY2} strokeWidth="3" strokeLinecap="round" />
      <path d="M150 80 C 160 120, 205 132, 225 108 S 250 72, 300 60" fill="none" stroke="#E8590C" strokeWidth="3" strokeLinecap="round" strokeDasharray="5 5" />
      <g transform="translate(188 80)">
        <circle r="13" fill="#FFF4E6" stroke="#E8590C" strokeWidth="2" />
        <path d="M-6 0 H6" stroke="#E8590C" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g transform="translate(26 26)">
        <rect width="98" height="22" rx="11" fill="#fff" stroke="#D3DEEB" />
        <circle cx="13" cy="11" r="4" fill="#E8590C" />
        <text x="23" y="15" fontSize="9.5" fill="#33475E" fontFamily="inherit">
          Route deviation
        </text>
      </g>
    </Frame>
  );
}

export function ArtTelemetry() {
  const pts = [
    [24, 98], [50, 92], [76, 100], [102, 88], [128, 94], [154, 86], [180, 96], [206, 90], [232, 99], [258, 91], [284, 95],
  ];
  return (
    <Frame label="Illustration: cargo temperature readings staying inside the agreed band">
      <rect x="10" y="10" width="300" height="160" rx="14" fill="#F2F6FB" />
      <rect x="22" y="64" width="276" height="56" fill={GREEN} opacity="0.1" />
      <line x1="22" x2="298" y1="64" y2="64" stroke={GREEN} strokeDasharray="4 4" opacity="0.6" />
      <line x1="22" x2="298" y1="120" y2="120" stroke={GREEN} strokeDasharray="4 4" opacity="0.6" />
      <text x="26" y="58" fontSize="9" fill="#4B6078" fontFamily="inherit">
        8 °C
      </text>
      <text x="26" y="134" fontSize="9" fill="#4B6078" fontFamily="inherit">
        2 °C
      </text>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2.6" fill="#fff" stroke={BLUE} strokeWidth="1.6" />
      ))}
      <g transform="translate(232 22)">
        <rect width="66" height="24" rx="12" fill={NAVY} />
        <text x="11" y="16" fontSize="9.5" fill="#fff" fontFamily="inherit">
          Sensor 1
        </text>
      </g>
    </Frame>
  );
}

export function ArtProofOfDelivery() {
  return (
    <Frame label="Illustration: a signed electronic proof-of-delivery document with a photo">
      <rect x="54" y="16" width="150" height="152" rx="10" fill="#fff" stroke="#D3DEEB" />
      <rect x="70" y="32" width="70" height="8" rx="4" fill={NAVY2} />
      {[50, 62, 74].map((y) => (
        <rect key={y} x="70" y={y} width={y === 74 ? 70 : 110} height="5" rx="2.5" fill="#D6E0EC" />
      ))}
      <path d="M74 128 c 10 -18, 18 10, 28 -6 s 14 12, 24 -4 s 12 6, 22 0" fill="none" stroke={NAVY2} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="70" x2="188" y1="140" y2="140" stroke="#C9D6E6" />
      <g transform="translate(176 76) rotate(-8)">
        <rect width="92" height="70" rx="8" fill="#DDE8F5" stroke="#fff" strokeWidth="4" />
        <path d="M8 58 L34 30 L52 48 L64 38 L86 58 Z" fill="#9DB8DA" />
        <circle cx="66" cy="20" r="7" fill="#fff" />
      </g>
      <g transform="translate(150 112)">
        <circle r="17" fill={GREEN} opacity="0.12" />
        <circle r="17" fill="none" stroke={GREEN} strokeWidth="2" />
        <path d="M-7 0 l4.5 4.5 l9 -9" stroke={GREEN} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </g>
    </Frame>
  );
}

export function ArtAdjudication() {
  const nodes = Array.from({ length: 5 }, (_, i) => {
    const a = (-90 + i * 72) * (Math.PI / 180);
    return [160 + Math.cos(a) * 74, 92 + Math.sin(a) * 62] as const;
  });
  return (
    <Frame label="Illustration: independent validators evaluating one condition and agreeing on an outcome">
      {nodes.map(([x, y], i) => (
        <line key={i} x1={x} y1={y} x2="160" y2="92" stroke={SKY} strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="3 4" />
      ))}
      <circle cx="160" cy="92" r="34" fill={NAVY2} stroke={SKY} strokeOpacity="0.5" />
      <g stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(160 92)">
        <path d="M0 -16 V14 M-12 14 H12 M-18 -8 H18" />
        <path d="M-18 -8 L-25 6 A7 4 0 0 0 -11 6 Z M18 -8 L11 6 A7 4 0 0 0 25 6 Z" />
      </g>
      {nodes.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="14" fill={NAVY} stroke={SKY} strokeWidth="1.5" />
          <path d="M-5 0.5 l3.2 3.2 l6.4 -7" stroke={GREEN} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </Frame>
  );
}

/* ───────────────────────── logistics-mode scenes (viewBox 0 0 400 240) ───────────────────────── */

const SceneFrame = ({ children, label, tone = "#E6EFFA" }: { children: React.ReactNode; label: string; tone?: string }) => (
  <svg viewBox="0 0 400 240" className="h-full w-full" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
    <rect width="400" height="240" fill={tone} />
    {children}
  </svg>
);

export function SceneRoadFreight() {
  return (
    <SceneFrame label="Road freight: a tractor-trailer on a highway">
      <path d="M0 150 L400 132 L400 240 L0 240 Z" fill="#24395A" />
      <path d="M0 202 L400 184" stroke="#fff" strokeOpacity="0.5" strokeWidth="4" strokeDasharray="26 16" className="fs-dash" />
      <path d="M0 150 C 80 120, 160 128, 220 110 S 340 92, 400 96" fill="none" stroke="#C3D3E8" strokeWidth="2" />
      <g transform="translate(70 198) scale(0.62)">
        <TruckSide id="mode-road" brand={false} />
      </g>
    </SceneFrame>
  );
}

export function SceneColdChain() {
  return (
    <SceneFrame label="Cold chain: a refrigerated trailer with a temperature probe" tone="#E3F2FF">
      <path d="M0 176 L400 176 L400 240 L0 240 Z" fill="#D2E2F3" />
      <g transform="translate(40 190) scale(0.6)">
        <TruckSide id="mode-cold" brand={false} reefer />
      </g>
      <g transform="translate(118 92)" stroke={BLUE} strokeWidth="3" strokeLinecap="round">
        <path d="M0 -20 V20 M-17 -10 L17 10 M-17 10 L17 -10" />
      </g>
      <g transform="translate(330 36)">
        <rect width="50" height="96" rx="25" fill="#fff" stroke="#C5D6EA" />
        <rect x="21" y="18" width="8" height="52" rx="4" fill="#E3ECF6" />
        <rect x="21" y="46" width="8" height="24" rx="4" fill={SKY} />
        <circle cx="25" cy="76" r="9" fill={SKY} />
      </g>
    </SceneFrame>
  );
}

export function SceneLastMile() {
  return (
    <SceneFrame label="Last-mile delivery: a van and parcels on a street grid" tone="#EDF3FA">
      <path d="M0 80 H400 M0 160 H400 M120 0 V240 M280 0 V240" stroke="#DCE6F2" strokeWidth="18" />
      <path d="M60 200 C 120 200, 120 120, 200 120 S 280 60, 330 60" fill="none" stroke={BLUE} strokeWidth="3" strokeDasharray="6 6" className="fs-dash" />
      {[[200, 120], [330, 60]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0 0 C -12 -14, -12 -30, 0 -30 S 12 -14, 0 0 Z" fill={x === 330 ? GREEN : BLUE} />
          <circle cy="-20" r="4.5" fill="#fff" />
        </g>
      ))}
      <g transform="translate(26 162)">
        <path d="M0 40 V8 Q0 0 8 0 H62 Q70 0 74 8 L86 26 Q90 30 90 36 V40 Z" fill={NAVY2} />
        <path d="M66 6 L80 26 H66 Z" fill="#BFE3FF" />
        <rect x="6" y="14" width="44" height="4" fill={BLUE} />
        {[20, 70].map((x) => (
          <g key={x}>
            <circle cx={x} cy="42" r="9" fill="#0E1828" />
            <circle cx={x} cy="42" r="4" fill="#CFD8E3" />
          </g>
        ))}
      </g>
      {[[150, 186], [172, 194], [160, 174]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect width="24" height="20" rx="2" fill="#D7B98C" />
          <rect x="10" width="4" height="20" fill="#C29E6B" />
        </g>
      ))}
    </SceneFrame>
  );
}

export function ScenePort() {
  return (
    <SceneFrame label="Port and container logistics: a gantry crane over stacked containers" tone="#E4EEF9">
      <rect y="186" width="400" height="54" fill="#C9D7E8" />
      {[
        [40, 158, "#5E86BD"], [86, 158, "#7FA3CF"], [132, 158, NAVY2], [178, 158, "#A9C2E3"],
        [63, 130, "#A9C2E3"], [109, 130, SKY], [155, 130, "#5E86BD"],
        [232, 158, "#7FA3CF"], [278, 158, "#5E86BD"], [324, 158, "#A9C2E3"], [255, 130, NAVY2], [301, 130, "#7FA3CF"],
      ].map(([x, y, c], i) => (
        <g key={i}>
          <rect x={x as number} y={y as number} width="44" height="27" rx="2" fill={c as string} />
          {[8, 16, 24, 32].map((d) => (
            <line key={d} x1={(x as number) + d + 2} x2={(x as number) + d + 2} y1={(y as number) + 4} y2={(y as number) + 23} stroke="#fff" strokeOpacity="0.25" />
          ))}
        </g>
      ))}
      <g stroke={NAVY2} strokeWidth="6" fill="none" strokeLinecap="round">
        <path d="M200 186 V40 M262 186 V40 M150 40 H360 M200 76 H262" />
      </g>
      <path d="M316 40 V98" stroke={NAVY2} strokeWidth="2" />
      <rect x="296" y="98" width="44" height="26" rx="2" fill={BLUE} />
    </SceneFrame>
  );
}

export function SceneHighValue() {
  return (
    <SceneFrame label="High-value cargo: a sealed trailer with a security seal" tone="#E8EEF7">
      <path d="M0 176 L400 176 L400 240 L0 240 Z" fill="#CBD8E8" />
      <g transform="translate(60 190) scale(0.6)">
        <TruckSide id="mode-hv" brand={false} trailer="#F4F7FB" />
      </g>
      <g transform="translate(140 52)">
        <path d="M0 -26 L26 -16 V6 C 26 22, 12 32, 0 38 C -12 32, -26 22, -26 6 V-16 Z" fill={NAVY} />
        <rect x="-9" y="0" width="18" height="15" rx="3" fill="#fff" />
        <path d="M-5 0 V-6 A5 5 0 0 1 5 -6 V0" stroke="#fff" strokeWidth="3" fill="none" />
      </g>
      <g transform="translate(300 54)">
        <rect width="74" height="28" rx="14" fill="#fff" stroke="#C5D6EA" />
        <circle cx="16" cy="14" r="5" fill={GREEN} />
        <text x="28" y="18.5" fontSize="11" fill="#33475E" fontFamily="inherit">
          Seal
        </text>
      </g>
    </SceneFrame>
  );
}

export function SceneContractLogistics() {
  return (
    <SceneFrame label="Contract logistics: warehouse racking with pallets" tone="#EEF3F9">
      <rect y="200" width="400" height="40" fill="#D5E0EC" />
      {[40, 160, 280].map((x) => (
        <g key={x}>
          <rect x={x} y="40" width="6" height="160" fill={NAVY2} />
          <rect x={x + 94} y="40" width="6" height="160" fill={NAVY2} />
          {[86, 136, 186].map((y) => (
            <rect key={y} x={x} y={y} width="100" height="5" fill={BLUE} />
          ))}
          {[86, 136, 186].map((y, j) => (
            <g key={`p${y}`}>
              {[0, 1].map((k) =>
                (x + j + k) % 3 === 0 && j === 1 ? null : (
                  <rect key={k} x={x + 12 + k * 40} y={y - 30} width="34" height="30" rx="2" fill={k ? "#D7B98C" : "#C9A877"} />
                ),
              )}
            </g>
          ))}
        </g>
      ))}
    </SceneFrame>
  );
}

/* ───────────────────────── CTA background ───────────────────────── */

export function CtaBackdrop() {
  return (
    <svg viewBox="0 0 1200 520" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="cta-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#fff" strokeOpacity="0.05" />
        </pattern>
        <radialGradient id="cta-glow" cx="0.8" cy="0.1" r="0.7">
          <stop offset="0" stopColor={BLUE} stopOpacity="0.35" />
          <stop offset="1" stopColor={BLUE} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="520" fill="url(#cta-grid)" />
      <rect width="1200" height="520" fill="url(#cta-glow)" />
      <path d="M-20 430 C 300 380, 700 470, 1220 360" fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="60" />
      <path d="M-20 430 C 300 380, 700 470, 1220 360" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" strokeDasharray="22 18" className="fs-dash" />
      <path d="M60 120 C 260 60, 420 200, 640 130 S 980 60, 1140 140" fill="none" stroke={SKY} strokeOpacity="0.35" strokeWidth="2" strokeDasharray="4 8" />
      {[[60, 120], [640, 130], [1140, 140]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="5" fill={SKY} fillOpacity="0.6" />
      ))}
      <g transform="translate(820 408) scale(0.8)" opacity="0.14">
        <TruckSide id="cta-truck" brand={false} cab="#ffffff" trailer="#ffffff" />
      </g>
    </svg>
  );
}
