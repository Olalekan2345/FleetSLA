/**
 * Telemetry CSV parser. Accepts a header row with any of:
 *   timestamp | time | recorded_at        (ISO-8601 or unix seconds)
 *   temperature_c | temp_c | temperature
 *   lat | latitude, lng | lon | longitude
 * Rows that fail validation are counted and ignored, never guessed.
 */
import type { NormalizedReading } from "./providers";

export interface ParsedTelemetry {
  temperature: NormalizedReading[];
  gps: NormalizedReading[];
  rejectedRows: number;
}

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === ";") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseTime(v: string): Date | null {
  if (!v) return null;
  if (/^\d{9,11}$/.test(v)) return new Date(Number(v) * 1000);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function num(v: string | undefined): number | null {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function parseTelemetryCsv(text: string, maxRows = 200_000): ParsedTelemetry {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { temperature: [], gps: [], rejectedRows: 0 };
  const header = splitLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const iTime = idx("timestamp", "time", "recorded_at", "datetime");
  const iTemp = idx("temperature_c", "temp_c", "temperature");
  const iLat = idx("lat", "latitude");
  const iLng = idx("lng", "lon", "long", "longitude");
  if (iTime < 0) throw new Error("CSV must have a timestamp column");
  const temperature: NormalizedReading[] = [];
  const gps: NormalizedReading[] = [];
  let rejected = 0;
  for (const line of lines.slice(1, maxRows + 1)) {
    const cells = splitLine(line);
    const at = parseTime(cells[iTime] ?? "");
    if (!at) {
      rejected++;
      continue;
    }
    let used = false;
    const t = iTemp >= 0 ? num(cells[iTemp]) : null;
    if (t !== null) {
      if (t < -100 || t > 100) rejected++;
      else {
        temperature.push({ kind: "TEMPERATURE", recordedAt: at, temperature: t });
        used = true;
      }
    }
    const lat = iLat >= 0 ? num(cells[iLat]) : null;
    const lng = iLng >= 0 ? num(cells[iLng]) : null;
    if (lat !== null && lng !== null) {
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) rejected++;
      else {
        gps.push({ kind: "GPS", recordedAt: at, lat, lng });
        used = true;
      }
    }
    if (!used && t === null && (lat === null || lng === null)) rejected++;
  }
  const byTime = (a: NormalizedReading, b: NormalizedReading) => a.recordedAt.getTime() - b.recordedAt.getTime();
  temperature.sort(byTime);
  gps.sort(byTime);
  return { temperature, gps, rejectedRows: rejected };
}
