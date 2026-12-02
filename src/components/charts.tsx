/**
 * Journey and telemetry charts. Pure SVG drawn ONLY from submitted evidence:
 * no basemap tiles, no synthetic coordinates. If there is no GPS evidence the
 * journey view says so instead of drawing anything.
 */
import type { LatLng, DeviationSegment } from "@/lib/engine/geo";

interface JourneyProps {
  actual: (LatLng & { at: string })[];
  approved: LatLng[] | null;
  destination: (LatLng & { radiusM: number | null }) | null;
  deviations: DeviationSegment[];
}

export function JourneyMap({ actual, approved, destination, deviations }: JourneyProps) {
  const pts: LatLng[] = [...actual, ...(approved ?? []), ...(destination ? [destination] : [])];
  if (pts.length === 0) return null;
  const W = 760;
  const H = 360;
  const pad = 24;
  const lat0 = (pts.reduce((s, p) => s + p.lat, 0) / pts.length) * (Math.PI / 180);
  const proj = (p: LatLng) => ({ x: p.lng * Math.cos(lat0), y: p.lat });
  const xs = pts.map((p) => proj(p).x);
  const ys = pts.map((p) => proj(p).y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1e-4);
  const sx = (W - 2 * pad) / span;
  const sy = (H - 2 * pad) / span;
  const s = Math.min(sx, sy);
  const offX = (W - (maxX - minX) * s) / 2;
  const offY = (H - (maxY - minY) * s) / 2;
  const toXY = (p: LatLng) => {
    const q = proj(p);
    return [offX + (q.x - minX) * s, H - (offY + (q.y - minY) * s)] as const;
  };
  const path = (line: LatLng[]) => line.map((p, i) => `${i ? "L" : "M"}${toXY(p)[0].toFixed(1)},${toXY(p)[1].toFixed(1)}`).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-md border border-slate-200 bg-slate-50" role="img" aria-label="Recorded route versus approved route">
        {approved && approved.length > 1 ? <path d={path(approved)} fill="none" stroke="#94a3b8" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 10" /> : null}
        {actual.length > 1 ? <path d={path(actual)} fill="none" stroke="#1a3a63" strokeWidth="2.5" strokeLinejoin="round" /> : null}
        {deviations.flatMap((d) => d.points).map((p, i) => {
          const [x, y] = toXY(p);
          return <circle key={i} cx={x} cy={y} r={3.5} fill="#b91c1c" />;
        })}
        {actual.length ? (() => {
          const [x, y] = toXY(actual[0]);
          return <circle cx={x} cy={y} r={5} fill="#1d4ed8" stroke="white" strokeWidth="2" />;
        })() : null}
        {destination ? (() => {
          const [x, y] = toXY(destination);
          return <rect x={x - 5} y={y - 5} width={10} height={10} fill="#15803d" stroke="white" strokeWidth="2" />;
        })() : null}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-navy-700" /> Recorded route ({actual.length} GPS fixes)</span>
        {approved?.length ? <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dashed border-slate-400" /> Approved corridor</span> : null}
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-700" /> First fix</span>
        {destination ? <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-green-700" /> Destination geofence centre</span> : null}
        {deviations.length ? <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-red-700" /> Outside corridor</span> : null}
      </div>
    </div>
  );
}

export function TemperatureChart({ readings, band }: { readings: { at: string; t: number }[]; band: { low: number | null; high: number | null } | null }) {
  if (readings.length === 0) return null;
  const W = 760;
  const H = 220;
  const padL = 40;
  const padR = 12;
  const padY = 16;
  const ts = readings.map((r) => Date.parse(r.at));
  const vals = readings.map((r) => r.t);
  const lo = Math.min(...vals, band?.low ?? Infinity) - 1;
  const hi = Math.max(...vals, band?.high ?? -Infinity) + 1;
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts) || t0 + 1;
  const x = (t: number) => padL + ((t - t0) / Math.max(1, t1 - t0)) * (W - padL - padR);
  const y = (v: number) => H - padY - ((v - lo) / Math.max(0.001, hi - lo)) * (H - 2 * padY);
  const d = readings.map((r, i) => `${i ? "L" : "M"}${x(ts[i]).toFixed(1)},${y(r.t).toFixed(1)}`).join(" ");
  const ticks = [lo + 1, (lo + hi) / 2, hi - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-md border border-slate-200 bg-white" role="img" aria-label="Temperature readings">
      {band && band.low !== null && band.high !== null ? <rect x={padL} width={W - padL - padR} y={y(band.high)} height={Math.max(0, y(band.low) - y(band.high))} fill="#dcfce7" /> : null}
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="#e2e8f0" />
          <text x={padL - 6} y={y(v) + 4} fontSize="10" textAnchor="end" fill="#64748b">
            {v.toFixed(1)}°
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke="#1a3a63" strokeWidth="1.8" />
      {readings.map((r, i) =>
        band && ((band.low !== null && r.t < band.low) || (band.high !== null && r.t > band.high)) ? <circle key={i} cx={x(ts[i])} cy={y(r.t)} r={2.5} fill="#b91c1c" /> : null,
      )}
    </svg>
  );
}
