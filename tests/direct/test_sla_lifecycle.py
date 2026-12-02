"""SLA / shipment / evidence lifecycle and access control (direct mode)."""

import json

from conftest import hexaddr, T0_UNIX, h, standard_conditions


def test_create_valid_sla(flow):
    flow.create_sla()
    sla = flow.c.get_sla("sla-1")
    assert sla["status"] == "PROPOSED"
    assert sla["shipper"].lower() == hexaddr(flow.shipper)
    assert sla["carrier"].lower() == hexaddr(flow.carrier)
    assert sla["terms_hash"] == h("terms:sla-1")
    assert [c["condition_id"] for c in sla["conditions"]] == ["on_time", "cold_chain", "route_dev"]
    route = sla["conditions"][2]
    assert route["condition_type"] == "JUDGMENT"
    assert route["allowed_domains"] == ["511.example.gov"]
    assert flow.c.get_counts() == {"slas": 1, "shipments": 0}


def test_reject_duplicate_sla_id(flow):
    flow.create_sla()
    with flow.vm.expect_revert("SLA already exists"):
        flow.create_sla()


def test_reject_invalid_condition_definitions(flow):
    bad = standard_conditions()
    bad[1]["operator"] = "approximately"
    with flow.vm.expect_revert("Invalid operator"):
        flow.create_sla(conditions=bad)
    bad = standard_conditions()
    bad[2]["clause"] = "too short"
    with flow.vm.expect_revert("at least 20 characters"):
        flow.create_sla(conditions=bad)
    bad = standard_conditions()
    bad[0]["consequence_amount"] = "lots"
    with flow.vm.expect_revert("Invalid consequence_amount"):
        flow.create_sla(conditions=bad)


def test_reject_unauthorized_sla_modification(flow, direct_charlie):
    flow.create_sla()
    # outsider cannot accept, carrier cannot withdraw, outsider cannot withdraw
    flow.vm.sender = direct_charlie
    with flow.vm.expect_revert("Only the designated carrier"):
        flow.c.accept_sla("sla-1", h("terms:sla-1"))
    with flow.vm.expect_revert("Only the shipper"):
        flow.c.cancel_sla("sla-1")
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("Only the shipper"):
        flow.c.cancel_sla("sla-1")
    # accepted SLAs cannot be withdrawn by anyone
    flow.accept()
    flow.vm.sender = flow.shipper
    with flow.vm.expect_revert("Only proposed SLAs"):
        flow.c.cancel_sla("sla-1")
    assert flow.c.get_sla("sla-1")["status"] == "ACTIVE"


def test_carrier_accepts_sla_only_with_exact_terms(flow):
    flow.create_sla()
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("Terms hash mismatch"):
        flow.c.accept_sla("sla-1", h("different terms"))
    flow.accept()
    sla = flow.c.get_sla("sla-1")
    assert sla["status"] == "ACTIVE"
    assert sla["accepted_ts"] == T0_UNIX


def test_shipment_requires_active_sla_and_party(flow, direct_charlie):
    flow.create_sla()
    flow.vm.sender = flow.shipper
    with flow.vm.expect_revert("SLA is not active"):
        flow.c.create_shipment("shp-1", "sla-1", h("m"))
    flow.accept()
    flow.vm.sender = direct_charlie
    with flow.vm.expect_revert("not a party"):
        flow.c.create_shipment("shp-1", "sla-1", h("m"))
    flow.shipment()
    assert flow.c.get_status("shp-1") == "IN_TRANSIT"
    assert flow.c.get_sla("sla-1")["shipment_count"] == 1


def test_only_carrier_starts_trip_and_submits_delivery(flow):
    flow.create_sla()
    flow.accept()
    flow.vm.sender = flow.shipper
    flow.c.create_shipment("shp-1", "sla-1", h("m"))
    with flow.vm.expect_revert("Only the carrier can start"):
        flow.c.start_trip("shp-1")
    flow.vm.sender = flow.carrier
    flow.c.start_trip("shp-1")
    flow.vm.sender = flow.shipper
    with flow.vm.expect_revert("Only the carrier can submit delivery"):
        flow.c.submit_delivery("shp-1", T0_UNIX, "")


def test_register_evidence(flow):
    flow.ready()
    flow.evidence("ev-temp", "TEMPERATURE_READING", "96 readings, 15-min interval")
    flow.evidence("ev-closure", "WEB_SOURCE", "Closure notice", uri="https://511.example.gov/alerts/123", who=flow.shipper)
    sh = flow.c.get_shipment("shp-1")
    assert [e["evidence_id"] for e in sh["evidence"]] == ["ev-temp", "ev-closure"]
    assert sh["evidence"][1]["submitter"].lower() == hexaddr(flow.shipper)
    assert sh["evidence"][0]["content_hash"] == h("shp-1:ev-temp:96 readings, 15-min interval:")


def test_prevent_duplicate_evidence(flow):
    flow.ready()
    flow.evidence("ev-1", "PHOTO", "seal photo")
    with flow.vm.expect_revert("Evidence id already registered"):
        flow.evidence("ev-1", "PHOTO", "another")
    # identical content hash under a new id is rejected too
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("Duplicate evidence"):
        flow.c.register_evidence("shp-1", "ev-2", "PHOTO", h("shp-1:ev-1:seal photo:"), "", "", "copy")


def test_evidence_validation(flow, direct_charlie):
    flow.ready()
    flow.vm.sender = direct_charlie
    with flow.vm.expect_revert("not a party"):
        flow.c.register_evidence("shp-1", "ev-x", "PHOTO", h("x"), "", "", "")
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("https"):
        flow.c.register_evidence("shp-1", "ev-w", "WEB_SOURCE", h("w"), "http://511.example.gov/x", "", "")
    with flow.vm.expect_revert("Unknown evidence type"):
        flow.c.register_evidence("shp-1", "ev-t", "TELEPATHY", h("t"), "", "", "")
    with flow.vm.expect_revert("Invalid content_hash"):
        flow.c.register_evidence("shp-1", "ev-h", "PHOTO", "abc", "", "", "")


def test_prevent_editing_locked_evidence(flow):
    flow.ready()
    flow.evidence("ev-1", "TEMPERATURE_READING", "ok")
    flow.deliver_and_lock()
    assert flow.c.get_status("shp-1") == "EVIDENCE_LOCKED"
    with flow.vm.expect_revert("Evidence collection is closed"):
        flow.evidence("ev-late", "DOCUMENT", "late addition")
    with flow.vm.expect_revert("Evidence collection is closed"):
        flow.evidence("ev-late", "DOCUMENT", "late addition", who=flow.shipper)


def test_lock_requires_both_parties_until_window_elapses(flow):
    flow.ready()  # evidence window = 3600s
    flow.vm.sender = flow.carrier
    flow.c.submit_delivery("shp-1", T0_UNIX, "")
    flow.c.close_evidence_collection("shp-1")
    assert flow.c.get_status("shp-1") == "DELIVERED"  # shipper may still add evidence
    flow.evidence("ev-shipper", "DOCUMENT", "receiving note", who=flow.shipper)
    flow.vm.warp("2026-03-01T09:00:01Z")  # window elapsed
    flow.vm.sender = flow.carrier
    flow.c.close_evidence_collection("shp-1")
    assert flow.c.get_status("shp-1") == "EVIDENCE_LOCKED"


def test_pod_must_be_registered(flow):
    flow.ready()
    flow.vm.sender = flow.carrier
    with flow.vm.expect_revert("Proof-of-delivery evidence is not registered"):
        flow.c.submit_delivery("shp-1", T0_UNIX, "ev-pod")
    flow.evidence("ev-pod", "EPOD", "signed ePOD")
    flow.vm.sender = flow.carrier
    flow.c.submit_delivery("shp-1", T0_UNIX, "ev-pod")
    assert flow.c.get_shipment("shp-1")["pod_evidence_id"] == "ev-pod"


def test_conditions_are_stored_verbatim(flow):
    flow.create_sla()
    cond = flow.c.get_sla("sla-1")["conditions"][1]
    assert cond["operator"] == "between"
    assert (cond["threshold_a"], cond["threshold_b"]) == ("2000", "8000")
    assert cond["consequence_amount"] == "1000"
    assert json.dumps(cond["evidence_types"]) == '["TEMPERATURE_READING"]'
