"""Full-consensus integration test (Layer 4/5).

Runs against a real GenLayer network with real validators and real LLMs:

    gltest tests/integration -v -s --network studionet

Every write carries fees quoted from the network (Studio v0.123+ is not gasless).
Every receipt is checked for execution success, not just ACCEPTED status.
"""

import hashlib
import json
import time

import pytest
from gltest import get_contract_factory
from gltest.assertions import tx_execution_succeeded

FEE_KEYS = ("distribution", "messageAllocations", "feeValue")


def _fees(estimate):
    return {k: estimate[k] for k in FEE_KEYS if k in estimate}


def h(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _write(gl_client, contract, account, method, args):
    estimate = gl_client.estimate_transaction_fees_for_write(
        address=contract.address, function_name=method, account=account, args=args
    )
    receipt = getattr(contract.connect(account), method)(args=args).transact(fees=_fees(estimate))
    assert tx_execution_succeeded(receipt), f"{method} did not execute successfully"
    time.sleep(1.5)  # stay well under studionet per-IP rate limits
    return receipt


@pytest.mark.slow
def test_full_sla_lifecycle_with_llm_consensus(gl_client, accounts):
    shipper, carrier = accounts[0], accounts[1]
    factory = get_contract_factory(contract_file_path="fleet_sla.py")
    contract = factory.deploy(args=[], account=shipper, fees=_fees(gl_client.estimate_transaction_fees()))

    deadline = int(time.time()) + 7 * 86400
    conditions = [
        {
            "condition_id": "on_time",
            "title": "Delivered before agreed deadline",
            "condition_type": "DETERMINISTIC",
            "severity": "MAJOR",
            "consequence": "SERVICE_CREDIT",
            "consequence_amount": "150",
            "consequence_currency": "USD",
            "metric": "delivery_unix_ts",
            "operator": "before_timestamp",
            "threshold_a": str(deadline),
            "evidence_types": ["DELIVERY_TIMESTAMP"],
        },
        {
            "condition_id": "route_dev",
            "title": "Route deviations justified",
            "condition_type": "JUDGMENT",
            "severity": "CRITICAL",
            "consequence": "FLAG_FOR_REVIEW",
            "clause": (
                "Route deviations from the approved corridor are permitted only when required by an "
                "emergency, a road closure, a law-enforcement instruction, or an approved safety intervention."
            ),
            "evidence_types": ["ROUTE_TRACE", "CARRIER_STATEMENT", "APPROVAL_EVENT"],
            "allowed_domains": [],
        },
    ]
    sla_args = ["sla-int-1", carrier.address, h("terms-int-1"), json.dumps(conditions), 3600, 86400, "CRITICAL", "INSUFFICIENT_EVIDENCE"]
    _write(gl_client, contract, shipper, "create_sla", sla_args)
    _write(gl_client, contract, carrier, "accept_sla", ["sla-int-1", h("terms-int-1")])
    _write(gl_client, contract, shipper, "create_shipment", ["shp-int-1", "sla-int-1", h("manifest-int-1")])
    _write(gl_client, contract, carrier, "start_trip", ["shp-int-1"])

    now_iso = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    evidence = [
        ("ev-dts", "DELIVERY_TIMESTAMP", carrier, "Consignee scanned ePOD at dock 3."),
        ("ev-route", "ROUTE_TRACE", shipper,
         "GPS trace: vehicle left the approved corridor at km 112, drove 46 km to a residential address, "
         "parked 3h 10m, then returned to the corridor. No road closures or incidents were reported on the "
         "approved corridor during the trip (dispatch log)."),
        ("ev-stmt", "CARRIER_STATEMENT", carrier,
         "Driver stopped at his home to collect personal belongings. No emergency occurred. Dispatch was not informed."),
    ]
    for eid, etype, who, summary in evidence:
        _write(gl_client, contract, who, "register_evidence", ["shp-int-1", eid, etype, h(eid + summary), "", now_iso, summary])

    _write(gl_client, contract, carrier, "submit_delivery", ["shp-int-1", int(time.time()) - 60, ""])
    _write(gl_client, contract, carrier, "close_evidence_collection", ["shp-int-1"])
    _write(gl_client, contract, shipper, "close_evidence_collection", ["shp-int-1"])

    delivered = int(time.time()) - 60
    _write(gl_client, contract, shipper, "record_measurement", ["shp-int-1", "on_time", str(delivered), str(delivered), 1, "ev-dts", h("dts")])

    # Judgment condition: real leader + validators with real LLMs must agree.
    _write(gl_client, contract, shipper, "request_adjudication", ["shp-int-1", "route_dev"])
    adjudication = contract.get_adjudication(args=["shp-int-1", "route_dev"]).call()
    print("ADJUDICATION:", json.dumps(adjudication, indent=2))
    assert adjudication["method"] == "GENLAYER"
    assert adjudication["outcome"] == "BREACH"
    assert adjudication["reason_code"] in ("UNJUSTIFIED_DEVIATION", "REQUIREMENT_NOT_MET", "EXCLUDED_EVENT_NOT_ESTABLISHED")
    assert "ev-route" in adjudication["evidence_used"] or "ev-stmt" in adjudication["evidence_used"]

    _write(gl_client, contract, carrier, "finalize_shipment", ["shp-int-1"])
    shipment = contract.get_shipment(args=["shp-int-1"]).call()
    print("SHIPMENT:", json.dumps({k: shipment[k] for k in ("status", "final_outcome", "consequences")}, indent=2))
    assert shipment["status"] == "FINALIZED"
    assert shipment["final_outcome"] == "BREACH"  # CRITICAL judgment breach dominates
