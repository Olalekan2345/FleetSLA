/**
 * Layer 1: deterministic SLA engine. Test fixtures below are synthetic and
 * exist only inside this test file.
 */
import { describe, expect, it } from "vitest";
import { computeFinalOutcome, evaluateRule, measure, type EngineEvidence, type EngineReading } from "@/lib/engine/deterministic";
import { distanceToPolylineMetres, haversineMetres, deviationSegments } from "@/lib/engine/geo";
import { toBaseUnits, METRICS, fromBaseUnits } from "@/lib/engine/metrics";
import { parseTelemetryCsv } from "@/lib/evidence/csv";

const start = new Date("2026-03-01T08:00:00Z");
const end = new Date("2026-03-01T14:00:00Z");
const ctx = { startedAt: start, deliveredAt: end, destination: { lat: 38.5816, lng: -121.4944 }, approvedRoute: [{ lat: 39.5296, lng: -119.8138 }, { lat: 38.5816, lng: -121.4944 }] };

function ev(key: string, type: string, extra: Partial<EngineEvidence> = {}): EngineEvidence {
  return { evidenceKey: key, type, contentHash: key.padEnd(64, "0"), capturedAt: null, metadata: null, registeredOnChain: true, ...extra };
}

function temps(key: string, values: number[], everyMin = 15, from = start): EngineReading[] {
  return values.map((t, i) => ({ evidenceKey: key, kind: "TEMPERATURE", recordedAt: new Date(from.getTime() + i * everyMin * 60_000), temperature: t }));
}

const coldChain = { conditionKey: "c2-cold", metric: "temperature_milli_c", operator: "between" as const, thresholdA: "2000", thresholdB: "8000", thresholdBUnused: "", maxGapMinutes: 30 };

describe("on-time delivery", () => {
  const deadline = String(Math.floor(Date.parse("2026-03-01T15:00:00Z") / 1000));
  const cond = { conditionKey: "c1-ontime", metric: "delivery_unix_ts", operator: "before_timestamp" as const, thresholdA: deadline, thresholdB: "" };

  it("passes when delivered before the deadline", () => {
    const m = measure(cond, ctx, [ev("ev-dts", "DELIVERY_TIMESTAMP", { metadata: { deliveredAt: "2026-03-01T14:10:00Z" } })], []);
    expect(m.sampleCount).toBe(1);
    expect(evaluateRule(cond.operator, cond.thresholdA, "", Number(m.observedLow), Number(m.observedHigh), m.sampleCount)).toBe("COMPLIANT");
  });

  it("fails when delivered late", () => {
    const m = measure(cond, ctx, [ev("ev-dts", "DELIVERY_TIMESTAMP", { metadata: { deliveredAt: "2026-03-01T15:00:01Z" } })], []);
    expect(evaluateRule(cond.operator, cond.thresholdA, "", Number(m.observedLow), Number(m.observedHigh), m.sampleCount)).toBe("BREACH");
  });

  it("uses the latest time when sources conflict (conservative)", () => {
    const m = measure(
      cond,
      ctx,
      [ev("ev-a", "DELIVERY_TIMESTAMP", { metadata: { deliveredAt: "2026-03-01T14:00:00Z" } }), ev("ev-b", "EPOD", { metadata: { deliveredAt: "2026-03-01T16:00:00Z" } })],
      [],
    );
    expect(m.notes[0]).toMatch(/disagree/);
    expect(evaluateRule(cond.operator, cond.thresholdA, "", Number(m.observedLow), Number(m.observedHigh), m.sampleCount)).toBe("BREACH");
  });

  it("ignores evidence that is not registered on-chain", () => {
    const m = measure(cond, ctx, [ev("ev-dts", "DELIVERY_TIMESTAMP", { registeredOnChain: false, metadata: { deliveredAt: "2026-03-01T14:10:00Z" } })], []);
    expect(m.sampleCount).toBe(0);
  });
});

describe("temperature", () => {
  it("passes when all readings are within range", () => {
    const m = measure(coldChain, ctx, [ev("ev-t", "TEMPERATURE_READING")], temps("ev-t", Array.from({ length: 25 }, (_, i) => 3 + (i % 4))));
    expect([m.observedLow, m.observedHigh]).toEqual(["3000", "6000"]);
    expect(evaluateRule("between", "2000", "8000", +m.observedLow, +m.observedHigh, m.sampleCount)).toBe("COMPLIANT");
  });

  it("detects a breach", () => {
    const values = Array.from({ length: 25 }, () => 5);
    values[12] = 9.4;
    const m = measure(coldChain, ctx, [ev("ev-t", "TEMPERATURE_READING")], temps("ev-t", values));
    expect(m.observedHigh).toBe("9400");
    expect(evaluateRule("between", "2000", "8000", +m.observedLow, +m.observedHigh, m.sampleCount)).toBe("BREACH");
  });

  it("missing telemetry is insufficient evidence, not a pass", () => {
    const m = measure(coldChain, ctx, [], []);
    expect(m.sampleCount).toBe(0);
    expect(evaluateRule("between", "2000", "8000", 0, 0, m.sampleCount)).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("a gap larger than the agreed maximum yields insufficient evidence", () => {
    const readings = [...temps("ev-t", [4, 4, 4]), ...temps("ev-t", [4, 4], 15, new Date("2026-03-01T13:30:00Z"))];
    const m = measure(coldChain, ctx, [ev("ev-t", "TEMPERATURE_READING")], readings);
    expect(m.sampleCount).toBe(0);
    expect(m.notes[0]).toMatch(/gap/);
  });

  it("readings outside the trip window are excluded", () => {
    const before = temps("ev-t", [20], 15, new Date("2026-03-01T07:00:00Z"));
    const m = measure({ ...coldChain, maxGapMinutes: null }, ctx, [ev("ev-t", "TEMPERATURE_READING")], [...before, ...temps("ev-t", [4, 5, 6])]);
    expect(m.observedHigh).toBe("6000");
  });

  it("input hash is deterministic and covers evidence hashes", () => {
    const e = [ev("ev-t", "TEMPERATURE_READING")];
    const r = temps("ev-t", [4, 5]);
    const a = measure({ ...coldChain, maxGapMinutes: null }, ctx, e, r);
    const b = measure({ ...coldChain, maxGapMinutes: null }, ctx, e, r);
    const c = measure({ ...coldChain, maxGapMinutes: null }, ctx, [ev("ev-t", "TEMPERATURE_READING", { contentHash: "f".repeat(64) })], r);
    expect(a.inputHash).toBe(b.inputHash);
    expect(a.inputHash).not.toBe(c.inputHash);
    expect(a.inputHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("geofence, route, seals, quantity", () => {
  it("geofence uses the last GPS fix before delivery", () => {
    const gps: EngineReading[] = [
      { evidenceKey: "ev-g", kind: "GPS", recordedAt: new Date("2026-03-01T13:50:00Z"), lat: 38.5817, lng: -121.4945 },
      { evidenceKey: "ev-g", kind: "GPS", recordedAt: new Date("2026-03-01T15:00:00Z"), lat: 40, lng: -100 },
    ];
    const m = measure({ conditionKey: "geo", metric: "delivery_distance_m", operator: "within_geofence", thresholdA: "200", thresholdB: "" }, ctx, [ev("ev-g", "ROUTE_TRACE")], gps);
    expect(Number(m.observedHigh)).toBeLessThan(50);
    expect(evaluateRule("within_geofence", "200", "", +m.observedLow, +m.observedHigh, 1)).toBe("COMPLIANT");
  });

  it("route deviation measures max distance from the corridor", () => {
    const onRoute = { lat: 39.0556, lng: -120.6541 }; // roughly on the segment
    const off = { lat: 39.3, lng: -120.6541 };
    expect(distanceToPolylineMetres(onRoute, ctx.approvedRoute)).toBeLessThan(5000);
    expect(distanceToPolylineMetres(off, ctx.approvedRoute)).toBeGreaterThan(20000);
    const segs = deviationSegments(
      [
        { ...onRoute, at: new Date("2026-03-01T09:00:00Z") },
        { ...off, at: new Date("2026-03-01T09:30:00Z") },
        { ...onRoute, at: new Date("2026-03-01T10:00:00Z") },
      ],
      ctx.approvedRoute,
      5000,
    );
    expect(segs).toHaveLength(1);
    expect(segs[0].points).toHaveLength(1);
  });

  it("seal_intact requires every seal event to record its state", () => {
    const cond = { conditionKey: "seal", metric: "seal_intact", operator: "boolean_true" as const, thresholdA: "", thresholdB: "" };
    expect(measure(cond, ctx, [ev("ev-s1", "SEAL_EVENT", { metadata: { sealIntact: true } })], []).observedLow).toBe("1");
    expect(measure(cond, ctx, [ev("ev-s1", "SEAL_EVENT", { metadata: { sealIntact: true } }), ev("ev-s2", "SEAL_EVENT", { metadata: { sealIntact: false } })], []).observedLow).toBe("0");
    expect(measure(cond, ctx, [ev("ev-s1", "SEAL_EVENT", { metadata: {} })], []).sampleCount).toBe(0);
  });

  it("haversine sanity", () => {
    expect(Math.round(haversineMetres({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) / 1000)).toBe(111);
  });
});

describe("rule parity with the contract", () => {
  // Same table as tests/direct/test_deterministic.py::test_all_operators
  const cases: [string, string, string, number, number, string][] = [
    ["equals", "5", "", 5, 5, "COMPLIANT"],
    ["equals", "5", "", 4, 5, "BREACH"],
    ["not_equals", "5", "", 6, 9, "COMPLIANT"],
    ["not_equals", "5", "", 4, 6, "BREACH"],
    ["less_than", "10", "", 1, 9, "COMPLIANT"],
    ["less_than", "10", "", 1, 10, "BREACH"],
    ["less_than_or_equal", "10", "", 1, 10, "COMPLIANT"],
    ["greater_than", "10", "", 11, 20, "COMPLIANT"],
    ["greater_than", "10", "", 10, 20, "BREACH"],
    ["greater_than_or_equal", "10", "", 10, 20, "COMPLIANT"],
    ["between", "2", "8", 2, 8, "COMPLIANT"],
    ["within_geofence", "150000", "", 0, 149000, "COMPLIANT"],
    ["within_geofence", "150000", "", 0, 151000, "BREACH"],
    ["duration_less_than", "7200", "", 0, 7100, "COMPLIANT"],
    ["count_less_than", "3", "", 0, 3, "BREACH"],
    ["boolean_true", "", "", 1, 1, "COMPLIANT"],
    ["boolean_true", "", "", 0, 0, "BREACH"],
  ];
  it.each(cases)("%s %s,%s on [%d,%d] -> %s", (op, a, b, lo, hi, expected) => {
    expect(evaluateRule(op as never, a, b, lo, hi, 1)).toBe(expected);
  });
});

describe("final outcome policy (mirror of contract)", () => {
  it("late but justified -> partial breach", () => {
    expect(computeFinalOutcome([{ severity: "MAJOR", outcome: "BREACH" }, { severity: "CRITICAL", outcome: "COMPLIANT" }], ["CRITICAL"], "INSUFFICIENT_EVIDENCE")).toBe("PARTIAL_BREACH");
  });
  it("critical breach dominates", () => {
    expect(computeFinalOutcome([{ severity: "CRITICAL", outcome: "BREACH" }, { severity: "MAJOR", outcome: "INSUFFICIENT_EVIDENCE" }], ["CRITICAL"], "INSUFFICIENT_EVIDENCE")).toBe("BREACH");
  });
  it("insufficient major evidence blocks a pass", () => {
    expect(computeFinalOutcome([{ severity: "MAJOR", outcome: "INSUFFICIENT_EVIDENCE" }], ["CRITICAL"], "INSUFFICIENT_EVIDENCE")).toBe("INSUFFICIENT_EVIDENCE");
  });
  it("treat-as-breach policy", () => {
    expect(computeFinalOutcome([{ severity: "CRITICAL", outcome: "INSUFFICIENT_EVIDENCE" }], ["CRITICAL"], "TREAT_AS_BREACH")).toBe("BREACH");
  });
});

describe("units and CSV", () => {
  it("converts display units to base units", () => {
    expect(toBaseUnits(METRICS.temperature_milli_c, "7.95")).toBe("7950");
    expect(toBaseUnits(METRICS.delivery_unix_ts, "2026-03-01T15:00:00Z")).toBe("1772377200");
    expect(fromBaseUnits(METRICS.temperature_milli_c, "7950")).toBe("7.95 °C");
  });
  it("parses telemetry CSV and rejects malformed rows", () => {
    const csv = "timestamp,temperature_c,lat,lng\n2026-03-01T08:00:00Z,4.1,39.5,-119.8\nnot-a-date,4,1,1\n2026-03-01T08:15:00Z,250,,\n1772353800,4.3,,";
    const p = parseTelemetryCsv(csv);
    expect(p.temperature.map((r) => r.temperature)).toEqual([4.1, 4.3]);
    expect(p.gps).toHaveLength(1);
    expect(p.rejectedRows).toBe(2);
  });
});
