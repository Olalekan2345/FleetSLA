"""Shared helpers for FleetSLA direct-mode contract tests.

Everything here is a TEST FIXTURE. Nothing in this directory is used by the
production application or inserted into any production database.
"""

import hashlib
import json
import os

import pytest

# FLEETSLA_CONTRACT=build runs the suite against the deploy artifact (scripts/build_contract.py)
_CONTRACTS = os.path.join(os.path.dirname(__file__), "..", "..", "contracts")
CONTRACT = (
    os.path.join(_CONTRACTS, "build", "fleet_sla.deploy.py")
    if os.environ.get("FLEETSLA_CONTRACT") == "build"
    else os.path.join(_CONTRACTS, "fleet_sla.py")
)

# Keep runs reproducible and offline-friendly (see genlayer-dev direct-tests skill)
os.environ.setdefault("GENVM_VERSION", "v0.6.0-rc14")

# Windows-only workaround for genlayer-test 0.30.2: the direct loader unlinks a
# temp file that is still open as stdin. POSIX allows that; Windows raises
# PermissionError (WinError 32). Defer those deletions to process exit.
if os.name == "nt":
    import atexit
    import tempfile

    _real_unlink = os.unlink
    _deferred = []
    _tmpdir = os.path.normcase(os.path.abspath(tempfile.gettempdir()))

    def _tolerant_unlink(path, *args, **kwargs):
        try:
            _real_unlink(path, *args, **kwargs)
        except PermissionError:
            p = os.path.normcase(os.path.abspath(str(path)))
            if not p.startswith(_tmpdir):
                raise
            _deferred.append(str(path))

    def _cleanup():
        for p in _deferred:
            try:
                _real_unlink(p)
            except OSError:
                pass

    os.unlink = _tolerant_unlink
    atexit.register(_cleanup)

T0 = "2026-03-01T08:00:00Z"
T0_UNIX = 1772352000  # 2026-03-01T08:00:00Z


def hexaddr(a) -> str:
    """Fixture addresses are raw bytes before the SDK loads, Address objects after."""
    if isinstance(a, (bytes, bytearray)):
        return "0x" + bytes(a).hex()
    return a.as_hex


def iso(unix_ts: int) -> str:
    import datetime
    return datetime.datetime.fromtimestamp(unix_ts, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def h(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def llm_text(text: str) -> str:
    """genlayer-test 0.30 json.loads() string mocks; wrap once more (see skill)."""
    return json.dumps(text)


def llm_json(obj) -> str:
    return llm_text(json.dumps(obj))


ADJUDICATION_PROMPT = r"TASK: Decide whether the shipment complied"
FACTS_PROMPT = r"TASK: Extract stable, factual information from a web page"

ROUTE_CLAUSE = (
    "Route deviations are permitted when required by an emergency, road closure, "
    "law-enforcement instruction, or approved safety intervention."
)


def standard_conditions():
    return [
        {
            "condition_id": "on_time",
            "title": "Delivered before agreed deadline",
            "condition_type": "DETERMINISTIC",
            "severity": "MAJOR",
            "consequence": "SERVICE_CREDIT",
            "consequence_amount": "250.00",
            "consequence_currency": "USD",
            "metric": "delivery_unix_ts",
            "operator": "before_timestamp",
            "threshold_a": str(T0_UNIX + 86400),
            "evidence_types": ["DELIVERY_TIMESTAMP"],
        },
        {
            "condition_id": "cold_chain",
            "title": "Cargo temperature 2-8 C",
            "condition_type": "DETERMINISTIC",
            "severity": "CRITICAL",
            "consequence": "PENALTY",
            "consequence_amount": "1000",
            "consequence_currency": "USD",
            "metric": "temperature_milli_c",
            "operator": "between",
            "threshold_a": "2000",
            "threshold_b": "8000",
            "evidence_types": ["TEMPERATURE_READING"],
        },
        {
            "condition_id": "route_dev",
            "title": "Route deviations justified",
            "condition_type": "JUDGMENT",
            "severity": "MAJOR",
            "consequence": "FLAG_FOR_REVIEW",
            "clause": ROUTE_CLAUSE,
            "evidence_types": ["ROUTE_TRACE", "WEB_SOURCE", "CARRIER_STATEMENT"],
            "allowed_domains": ["511.example.gov"],
        },
    ]


class Flow:
    """Drives a contract through the shipment lifecycle with alice=shipper, bob=carrier."""

    def __init__(self, vm, contract, shipper, carrier):
        self.vm = vm
        self.c = contract
        self.shipper = shipper
        self.carrier = carrier

    def create_sla(self, sla_id="sla-1", conditions=None, evidence_window=3600, dispute_window=86400,
                   breach_severities="CRITICAL", insufficient_policy="INSUFFICIENT_EVIDENCE"):
        self.vm.sender = self.shipper
        self.c.create_sla(
            sla_id,
            hexaddr(self.carrier),
            h("terms:" + sla_id),
            json.dumps(conditions if conditions is not None else standard_conditions()),
            evidence_window,
            dispute_window,
            breach_severities,
            insufficient_policy,
        )

    def accept(self, sla_id="sla-1"):
        self.vm.sender = self.carrier
        self.c.accept_sla(sla_id, h("terms:" + sla_id))

    def shipment(self, shipment_id="shp-1", sla_id="sla-1"):
        self.vm.sender = self.shipper
        self.c.create_shipment(shipment_id, sla_id, h("manifest:" + shipment_id))
        self.vm.sender = self.carrier
        self.c.start_trip(shipment_id)

    def evidence(self, eid, etype, summary="", uri="", who=None, shipment_id="shp-1", captured_at=T0):
        self.vm.sender = who or self.carrier
        self.c.register_evidence(shipment_id, eid, etype, h(f"{shipment_id}:{eid}:{summary}:{uri}"), uri, captured_at, summary)

    def deliver_and_lock(self, shipment_id="shp-1", delivered_ts=T0_UNIX + 3600):
        # the contract rejects delivery times in the future, so advance the clock first
        self.vm.warp(iso(delivered_ts + 60))
        self.vm.sender = self.carrier
        self.c.submit_delivery(shipment_id, delivered_ts, "")
        self.c.close_evidence_collection(shipment_id)
        self.vm.sender = self.shipper
        self.c.close_evidence_collection(shipment_id)

    def ready(self, conditions=None):
        """SLA accepted, shipment in transit."""
        self.create_sla(conditions=conditions)
        self.accept()
        self.shipment()


@pytest.fixture
def flow(direct_vm, direct_deploy, direct_alice, direct_bob):
    direct_vm.warp(T0)
    contract = direct_deploy(CONTRACT)
    return Flow(direct_vm, contract, direct_alice, direct_bob)
