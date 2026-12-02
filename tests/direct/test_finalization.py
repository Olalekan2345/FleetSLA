"""Hybrid final decision, consequences, disputes, mutual resolution."""

import json

from conftest import hexaddr, ADJUDICATION_PROMPT, T0_UNIX, h, llm_json

DEADLINE = T0_UNIX + 86400


def _prepare(flow, breach_severities="CRITICAL", insufficient_policy="INSUFFICIENT_EVIDENCE"):
    flow.create_sla(breach_severities=breach_severities, insufficient_policy=insufficient_policy)
    flow.accept()
    flow.shipment()
    flow.evidence("ev-dts", "DELIVERY_TIMESTAMP", "ePOD time")
    flow.evidence("ev-temp", "TEMPERATURE_READING", "logger")
    flow.evidence("ev-route", "ROUTE_TRACE", "detour via US-50")
    flow.deliver_and_lock()


def _measure(flow, cid, low, high, samples=1, src="ev-temp"):
    flow.vm.sender = flow.shipper
    flow.c.record_measurement("shp-1", cid, str(low), str(high), samples, src, h(cid))


def _judge(flow, outcome, reason, used):
    flow.vm.mock_llm(
        ADJUDICATION_PROMPT,
        llm_json({"outcome": outcome, "reason_code": reason, "evidence_used": used, "summary": "", "confidence": 0.8}),
    )
    flow.vm.sender = flow.carrier
    flow.c.request_adjudication("shp-1", "route_dev")


def test_finalize_requires_all_conditions(flow):
    _prepare(flow)
    _measure(flow, "cold_chain", 3000, 6000, 50)
    flow.vm.sender = flow.shipper
    with flow.vm.expect_revert("has not been evaluated"):
        flow.c.finalize_shipment("shp-1")


def test_hybrid_late_but_justified_is_partial_breach_with_user_defined_credit(flow):
    """ON_TIME = FAIL (MAJOR), ROUTE = PASS (justified), TEMPERATURE = PASS -> PARTIAL_BREACH."""
    _prepare(flow)
    _measure(flow, "on_time", DEADLINE + 1800, DEADLINE + 1800, 1, "ev-dts")
    _measure(flow, "cold_chain", 3000, 6000, 50)
    _judge(flow, "COMPLIANT", "APPROVED_DEVIATION", ["ev-route"])
    flow.vm.sender = flow.shipper
    flow.c.finalize_shipment("shp-1")
    sh = flow.c.get_shipment("shp-1")
    assert sh["status"] == "FINALIZED"
    assert sh["final_outcome"] == "PARTIAL_BREACH"
    assert sh["consequences"] == [{"amount": "250.00", "condition_id": "on_time", "consequence": "SERVICE_CREDIT", "currency": "USD"}]


def test_all_pass(flow):
    _prepare(flow)
    _measure(flow, "on_time", DEADLINE - 10, DEADLINE - 10, 1, "ev-dts")
    _measure(flow, "cold_chain", 3000, 6000, 50)
    _judge(flow, "COMPLIANT", "APPROVED_DEVIATION", ["ev-route"])
    flow.vm.sender = flow.carrier
    flow.c.finalize_shipment("shp-1")
    sh = flow.c.get_shipment("shp-1")
    assert sh["final_outcome"] == "PASS"
    assert sh["consequences"] == []


def test_critical_breach_is_full_breach(flow):
    _prepare(flow)
    _measure(flow, "on_time", DEADLINE - 10, DEADLINE - 10, 1, "ev-dts")
    _measure(flow, "cold_chain", 3000, 9500, 50)
    _judge(flow, "COMPLIANT", "APPROVED_DEVIATION", ["ev-route"])
    flow.vm.sender = flow.shipper
    flow.c.finalize_shipment("shp-1")
    sh = flow.c.get_shipment("shp-1")
    assert sh["final_outcome"] == "BREACH"
    assert [c["consequence"] for c in sh["consequences"]] == ["PENALTY"]


def test_insufficient_major_condition_yields_insufficient_evidence(flow):
    _prepare(flow)
    _measure(flow, "on_time", DEADLINE - 10, DEADLINE - 10, 1, "ev-dts")
    _measure(flow, "cold_chain", 3000, 6000, 50)
    _judge(flow, "INSUFFICIENT_EVIDENCE", "MISSING_EVIDENCE", [])
    flow.vm.sender = flow.shipper
    flow.c.finalize_shipment("shp-1")
    assert flow.c.get_shipment("shp-1")["final_outcome"] == "INSUFFICIENT_EVIDENCE"


def test_treat_insufficient_as_breach_policy(flow):
    _prepare(flow, insufficient_policy="TREAT_AS_BREACH")
    _measure(flow, "on_time", DEADLINE - 10, DEADLINE - 10, 1, "ev-dts")
    _measure(flow, "cold_chain", "", "", 0, "")  # telemetry missing on a CRITICAL condition
    _judge(flow, "COMPLIANT", "APPROVED_DEVIATION", ["ev-route"])
    flow.vm.sender = flow.shipper
    flow.c.finalize_shipment("shp-1")
    sh = flow.c.get_shipment("shp-1")
    assert sh["final_outcome"] == "BREACH"
    assert sh["consequences"][0]["condition_id"] == "cold_chain"


def _finalized(flow):
    _prepare(flow)
    _measure(flow, "on_time", DEADLINE + 1, DEADLINE + 1, 1, "ev-dts")
    _measure(flow, "cold_chain", 3000, 6000, 50)
    _judge(flow, "COMPLIANT", "APPROVED_DEVIATION", ["ev-route"])
    flow.vm.sender = flow.shipper
    flow.c.finalize_shipment("shp-1")


def test_dispute_within_window_and_no_unilateral_override(flow, direct_charlie):
    _finalized(flow)
    flow.vm.sender = direct_charlie
    with flow.vm.expect_revert("not a party"):
        flow.c.open_dispute("shp-1", h("statement"))
    flow.vm.sender = flow.carrier
    flow.c.open_dispute("shp-1", h("carrier statement"))
    sh = flow.c.get_shipment("shp-1")
    assert sh["status"] == "DISPUTED"
    assert sh["dispute_opened_by"].lower() == hexaddr(flow.carrier)
    assert sh["final_outcome"] == "PARTIAL_BREACH"  # recorded decision is untouched
    # one party alone cannot change the outcome
    flow.c.propose_resolution("shp-1", "PASS", h("settlement"))
    assert flow.c.get_shipment("shp-1")["final_outcome"] == "PARTIAL_BREACH"
    # a different proposal from the shipper does not resolve
    flow.vm.sender = flow.shipper
    flow.c.propose_resolution("shp-1", "PARTIAL_BREACH", h("settlement"))
    assert flow.c.get_shipment("shp-1")["status"] == "DISPUTED"
    # identical signed proposals resolve
    flow.vm.sender = flow.carrier
    flow.c.propose_resolution("shp-1", "PARTIAL_BREACH", h("settlement"))
    sh = flow.c.get_shipment("shp-1")
    assert (sh["status"], sh["final_outcome"]) == ("RESOLVED", "PARTIAL_BREACH")


def test_dispute_after_window_rejected(flow):
    _finalized(flow)
    flow.vm.warp("2026-03-03T08:00:00Z")  # > 86400s after finalization
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("Dispute window has closed"):
        flow.c.open_dispute("shp-1", h("late"))


def test_cannot_finalize_twice(flow):
    _finalized(flow)
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("not ready to finalize"):
        flow.c.finalize_shipment("shp-1")
