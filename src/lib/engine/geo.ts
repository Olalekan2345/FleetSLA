export interface LatLng {
  lat: number;
  lng: number;
}

const R = 6_371_000; // mean earth radius, metres

export function haversineMetres(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance from point p to segment ab using a local equirectangular projection (accurate for corridor-scale segments). */
export function pointToSegmentMetres(p: LatLng, a: LatLng, b: LatLng): number {
  const lat0 = ((a.lat + b.lat + p.lat) / 3) * (Math.PI / 180);
  const project = (q: LatLng) => ({ x: ((q.lng * Math.PI) / 180) * Math.cos(lat0) * R, y: ((q.lat * Math.PI) / 180) * R });
  const P = project(p);
  const A = project(a);
  const B = project(b);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((P.x - A.x) * dx + (P.y - A.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = A.x + t * dx;
  const cy = A.y + t * dy;
  return Math.hypot(P.x - cx, P.y - cy);
}

export function distanceToPolylineMetres(p: LatLng, line: LatLng[]): number {
  if (line.length === 0) return Number.POSITIVE_INFINITY;
  if (line.length === 1) return haversineMetres(p, line[0]);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < line.length - 1; i++) best = Math.min(best, pointToSegmentMetres(p, line[i], line[i + 1]));
  return best;
}

export interface DeviationSegment {
  from: string; // ISO
  to: string;
  maxDistanceM: number;
  points: LatLng[];
}

/** Consecutive GPS fixes that lie outside the corridor (distance > halfWidth). */
export function deviationSegments(points: (LatLng & { at: Date })[], route: LatLng[], corridorHalfWidthM: number): DeviationSegment[] {
  const out: DeviationSegment[] = [];
  let cur: DeviationSegment | null = null;
  for (const p of points) {
    const d = distanceToPolylineMetres(p, route);
    if (d > corridorHalfWidthM) {
      if (!cur) cur = { from: p.at.toISOString(), to: p.at.toISOString(), maxDistanceM: 0, points: [] };
      cur.to = p.at.toISOString();
      cur.maxDistanceM = Math.max(cur.maxDistanceM, Math.round(d));
      cur.points.push({ lat: p.lat, lng: p.lng });
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}
