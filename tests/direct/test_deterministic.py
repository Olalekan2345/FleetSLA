"""Deterministic conditions: compared in contract code, never by an LLM."""

from conftest import T0_UNIX, h

DEADLINE = T0_UNIX + 86400


def _locked(flow):
    flow.ready()
    flow.evidence("ev-dts", "DELIVERY_TIMESTAMP", "ePOD timestamp")
    flow.evidence("ev-temp", "TEMPERATURE_READING", "logger export")
    flow.deliver_and_lock()


def _measure(flow, cid, low, high, samples, sources="ev-temp"):
    flow.vm.sender = flow.shipper
    flow.c.record_measurement("shp-1", cid, str(low), str(high), samples, sources, h(f"{cid}:{low}:{high}"))
    return flow.c.get_adjudication("shp-1", cid)


def test_on_time_deterministic_pass(flow):
    _locked(flow)
    r = _measure(flow, "on_time", DEADLINE - 60, DEADLINE - 60, 1, "ev-dts")
    assert r["outcome"] == "COMPLIANT"
    assert r["method"] == "DETERMINISTIC"
    assert r["evidence_used"] == ["ev-dts"]


def test_on_time_boundary_is_inclusive(flow):
    _locked(flow)
    assert _measure(flow, "on_time", DEADLINE, DEADLINE, 1, "ev-dts")["outcome"] == "COMPLIANT"


def test_late_deterministic_fail(flow):
    _locked(flow)
    r = _measure(flow, "on_time", DEADLINE + 1, DEADLINE + 1, 1, "ev-dts")
    assert r["outcome"] == "BREACH"
    assert r["reason_code"] == "REQUIREMENT_NOT_MET"


def test_temperature_within_threshold(flow):
    _locked(flow)
    r = _measure(flow, "cold_chain", 2100, 7900, 96)
    assert r["outcome"] == "COMPLIANT"
    assert (r["observed_low"], r["observed_high"], r["sample_count"]) == ("2100", "7900", 96)


def test_temperature_breach(flow):
    _locked(flow)
    assert _measure(flow, "cold_chain", 2100, 8400, 96)["outcome"] == "BREACH"


def test_temperature_below_range_is_breach(flow):
    _locked(flow)
    assert _measure(flow, "cold_chain", 1500, 6000, 96)["outcome"] == "BREACH"


def test_missing_telemetry_is_insufficient_evidence(flow):
    _locked(flow)
    r = _measure(flow, "cold_chain", "", "", 0, "")
    assert r["outcome"] == "INSUFFICIENT_EVIDENCE"
    assert r["reason_code"] == "MISSING_EVIDENCE"


def test_measurement_requires_lock_and_registered_evidence(flow):
    flow.ready()
    flow.vm.sender = flow.shipper
    with flow.vm.expect_revert("Evidence must be locked"):
        flow.c.record_measurement("shp-1", "cold_chain", "3000", "4000", 5, "ev-temp", h("x"))
    flow.deliver_and_lock()
    with flow.vm.expect_revert("unregistered evidence"):
        flow.c.record_measurement("shp-1", "cold_chain", "3000", "4000", 5, "ev-ghost", h("x"))
    with flow.vm.expect_revert("must reference registered evidence"):
        flow.c.record_measurement("shp-1", "cold_chain", "3000", "4000", 5, "", h("x"))


def test_measurement_cannot_be_recorded_twice(flow):
    _locked(flow)
    _measure(flow, "cold_chain", 3000, 4000, 10)
    with flow.vm.expect_revert("already evaluated"):
        _measure(flow, "cold_chain", 3000, 9000, 10)


def test_judgment_condition_cannot_be_measured(flow):
    _locked(flow)
    with flow.vm.expect_revert("requires adjudication"):
        _measure(flow, "route_dev", 1, 1, 1)


def test_low_greater_than_high_rejected(flow):
    _locked(flow)
    with flow.vm.expect_revert("observed_low must be <= observed_high"):
        _measure(flow, "cold_chain", 5000, 4000, 2)


def test_all_operators(flow):
    """Exercise every operator via dedicated single-condition SLAs."""
    cases = [
        ("equals", "5", "", (5, 5), "COMPLIANT"),
        ("equals", "5", "", (4, 5), "BREACH"),
        ("not_equals", "5", "", (6, 9), "COMPLIANT"),
        ("not_equals", "5", "", (4, 6), "BREACH"),
        ("less_than", "10", "", (1, 9), "COMPLIANT"),
        ("less_than", "10", "", (1, 10), "BREACH"),
        ("less_than_or_equal", "10", "", (1, 10), "COMPLIANT"),
        ("greater_than", "10", "", (11, 20), "COMPLIANT"),
        ("greater_than", "10", "", (10, 20), "BREACH"),
        ("greater_than_or_equal", "10", "", (10, 20), "COMPLIANT"),
        ("between", "2", "8", (2, 8), "COMPLIANT"),
        ("within_geofence", "150000", "", (0, 149000), "COMPLIANT"),
        ("within_geofence", "150000", "", (0, 151000), "BREACH"),
        ("after_timestamp", str(T0_UNIX), "", (T0_UNIX + 5, T0_UNIX + 9), "COMPLIANT"),
        ("duration_less_than", "7200", "", (0, 7100), "COMPLIANT"),
        ("count_less_than", "3", "", (0, 3), "BREACH"),
        ("boolean_true", "", "", (1, 1), "COMPLIANT"),
        ("boolean_true", "", "", (0, 0), "BREACH"),
    ]
    for i, (op, a, b, (low, high), expected) in enumerate(cases):
        sla_id = f"sla-op-{i}"
        shp = f"shp-op-{i}"
        cond = {
            "condition_id": "cond1",
            "title": f"op {op}",
            "condition_type": "DETERMINISTIC",
            "severity": "MINOR",
            "metric": "metric1",
            "operator": op,
            "threshold_a": a,
            "threshold_b": b,
        }
        flow.create_sla(sla_id=sla_id, conditions=[cond])
        flow.accept(sla_id)
        flow.shipment(shp, sla_id)
        flow.evidence("ev-sum", "TELEMETRY_SUMMARY", "summary", shipment_id=shp)
        flow.deliver_and_lock(shp)
        flow.vm.sender = flow.carrier
        flow.c.record_measurement(shp, "cond1", str(low), str(high), 1, "ev-sum", h(shp))
        got = flow.c.get_adjudication(shp, "cond1")["outcome"]
        assert got == expected, f"{op} {a},{b} on [{low},{high}] -> {got}, expected {expected}"
