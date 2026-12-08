# Testing

| Layer | What | Command | Where |
|---|---|---|---|
| 1 | Pure TypeScript: deterministic engine, rule parity with the contract, units, CSV, SSRF, webhook HMAC, uploads, secrets, wallet sign-in, tx classification, settlement rules, SLA terms hashing | `npm test` | `tests/unit` |
| 1 | Tenant isolation + append-only audit against real PostgreSQL (`fleetsla_test`) | `npm test` | `tests/unit/tenancy.test.ts` |
| 2 | Direct-mode contract tests (genlayer-test, LLM and web mocked) | `npm run contract:test` | `tests/direct` |
| 3 | Equivalence-Principle tests: validator replay with different mocks (`direct_vm.run_validator`) | `npm run contract:test` | `tests/direct/test_adjudication.py` |
| 4 | Full GenVM + consensus on hosted Studio with real validators and LLMs | `npm run contract:test:integration` | `tests/integration` |
| 4 | Browser end-to-end through the real UI against studionet (test-only wallet, isolated `fleetsla_e2e` DB) | `npm run build && DATABASE_URL=…/fleetsla_e2e npm run e2e` | `tests/e2e` |
| 2 | Same direct-mode suite against the deploy artifact | `npm run contract:test:build` | `contracts/build/fleet_sla.deploy.py` |
| 5 | Public testnet deployment (Bradbury): consensus receipt verified; reads need a GenLayer node RPC (not publicly reachable) | see [DEPLOYMENT.md § Public testnet](DEPLOYMENT.md#3-public-testnet) | `deployments/testnet-bradbury.json` |

Contract lint: `npm run contract:lint` (genvm-linter 0.11.1rc2; gate accepts only the
documented E014 false positive for `@gl.storage.allow`).

All fixtures live in `tests/`; nothing is seeded into development or production databases.

## Required cases → tests

| Required case | Test |
|---|---|
| Create valid SLA | `test_sla_lifecycle.py::test_create_valid_sla`, `tenancy.test.ts` |
| Reject unauthorized SLA modification | `test_reject_unauthorized_sla_modification` |
| Carrier accepts SLA | `test_carrier_accepts_sla_only_with_exact_terms` |
| Register evidence | `test_register_evidence` |
| Prevent duplicate evidence | `test_prevent_duplicate_evidence` |
| Prevent editing locked evidence | `test_prevent_editing_locked_evidence` |
| On-time deterministic pass | `test_deterministic.py::test_on_time_deterministic_pass`, `deterministic.test.ts` |
| Late deterministic fail | `test_late_deterministic_fail`, `deterministic.test.ts` |
| Temperature within threshold | `test_temperature_within_threshold`, `deterministic.test.ts` |
| Temperature breach | `test_temperature_breach`, `deterministic.test.ts` |
| Missing telemetry | `test_missing_telemetry_is_insufficient_evidence`, gap rule in `deterministic.test.ts` |
| Justified route deviation | `test_adjudication.py::test_justified_route_deviation_with_road_closure_web_evidence` |
| Unjustified route deviation | `test_unjustified_route_deviation`; live: `tests/integration` (real consensus → BREACH) |
| Ambiguous deviation | `test_ambiguous_deviation_is_insufficient_not_forced` |
| Insufficient evidence | `test_insufficient_evidence_when_only_carrier_claim` |
| Road closure web evidence | `test_justified_route_deviation_with_road_closure_web_evidence` |
| Conflicting web sources | `test_conflicting_web_sources_between_leader_and_validator` |
| Prompt-injection evidence | `test_prompt_injection_evidence_is_fenced_as_data` |
| Successful GenLayer adjudication | `test_justified_…` (validator agrees); live integration test |
| Validator disagreement handling | `test_validator_disagrees_on_different_outcome`, `…_rejects_false_certainty…`, `…_low_evidence_overlap`, `…_tampered_leader_result`, `…_leader_errors…` |
| Transaction execution failure | `chain-and-settlement.test.ts` (FINALIZED + FINISHED_WITH_ERROR never applies effects) |
| Settlement not marked successful on failed transaction | `chain-and-settlement.test.ts › settlement` |
| Tenant isolation | `tenancy.test.ts` |
| Invalid structured output | `test_invalid_structured_output_reverts`, `test_unknown_evidence_citation_reverts` |
| Web failure | `test_web_failure_is_recorded_not_invented` |

## Results

Recorded runs on 2026-11-30 / 2026-12-01 (Windows 11, Node 24.14.1, Python 3.12.10):

* `npm run contract:test` — **57 passed** (direct mode, GenVM v0.6.0-rc14 / runner v0.4).
* `npm run contract:test:build` — **57 passed** against the 37.2 KB deploy artifact.
* `npm run contract:lint` — validation ok for source and artifact (FleetSLARegistry,
  18 methods: 5 view, 13 write); only E014 (known false positive) reported.
* Studio `gen_getContractSchemaForCode` dry run of the deploy artifact — schema returned.
* **Testnet Bradbury** deploy of the artifact — `ACCEPTED`, `MAJORITY_AGREE`,
  `FINISHED_WITH_RETURN` (`0xa37c2bFC…6061`). Before deploying, `eth_estimateGas`
  bisection showed the ~38.5 KB code limit that rejected the 54.6 KB original.
* `npm test` — **83 passed** in 4 files (incl. tenant isolation on PostgreSQL 17).
* `npm run lint`, `npm run typecheck` — clean. `npm run build` — succeeds.
* Studio dry run `gen_getContractSchemaForCode` on studio.genlayer.com — schema returned.
* `tests/integration/test_consensus_flow.py` on **studionet** — **1 passed in 377.86 s**:
  a fresh deploy plus 13 writes through real consensus; GenLayer adjudication returned `BREACH /
  UNJUSTIFIED_DEVIATION` citing `ev-route`, `ev-stmt`; shipment finalized `BREACH`.
  Log: [`tests/integration/last-run-studionet.log`](../tests/integration/last-run-studionet.log).

* `tests/e2e/full-flow.ts` through the **real UI** on **studionet** — **passed** (final run
  2026-12-01 10:12–10:18 UTC). Two browser contexts (shipper and carrier) each signed
  with their own throwaway test wallet; **13 transactions**, all `ACCEPTED` +
  `FINISHED_WITH_RETURN`, each verified by the server before state changed:
  propose → accept → record shipment → start trip → 3 × register evidence →
  submit delivery → 2 × seal → record measurement (temperature: PASS, contract rule)
  → request adjudication (GenLayer consensus: `BREACH / UNJUSTIFIED_DEVIATION`,
  citing the route trace and carrier statement) → finalize (`PARTIAL_BREACH`:
  MAJOR breach under a CRITICAL-only full-breach policy, `FLAG_FOR_REVIEW`
  triggered). That run used the first studionet deployment (`0x053D37aB…2D2f`, full
  54.6 KB source).
* E2E against the **redeployed** studionet contract (`0xdf2a468e…6B0e`, the size-reduced
  deploy artifact) — **passed** 2026-12-08 08:00–08:13 UTC: the same **13 transactions**,
  all executed successfully and verified by the server. This time the GenLayer
  adjudication returned **`INSUFFICIENT_EVIDENCE` / missing evidence**: validators agreed
  that the route trace and carrier statement establish an unexcused deviation, but the
  clause's required `APPROVAL_EVENT` evidence was never submitted, so the decision rules
  require an insufficient-evidence outcome rather than a forced verdict (finalized as
  `INSUFFICIENT_EVIDENCE`, no consequence triggered). Transaction
  `0xf79e7218…7789` is `FINALIZED` on the Studio explorer. Result:
  [`tests/e2e/last-run-result.json`](../tests/e2e/last-run-result.json); screenshots
  01–17 in [`docs/screenshots/`](screenshots) are from this run. (A 2026-12-02 attempt
  stopped after 6 of 13 transactions when studionet left a transaction `PENDING` for
  30 minutes.) With `E2E_RECORD_DIR` set, the run also video-records both parties
  (used for the demo video).
  Earlier E2E attempts found and fixed two real defects: genlayer-js
  `client.connect()` forces a MetaMask-only Snap (replaced with a plain
  add/switch-chain), and the evidence form's "default" classification was
  rejected by validation.

Windows note: genlayer-test 0.30.2's direct loader unlinks an open temp file, which
Windows forbids; `tests/direct/conftest.py` defers that deletion on Windows only.

## Remaining limitations

* **Public testnet reads:** the contract is deployed on Testnet Bradbury, but the
  public endpoint does not serve GenLayer reads (`gen_call`) and no node RPC was
  reachable, so the app runs against studionet (same artifact). Clarke was not used
  (node RPC unpublished).
* **Deploy artifact:** Bradbury's ~38.5 KB code limit means the deployed code is a
  form-only build of the source (comments/docstrings stripped, 1-space indent);
  CI keeps it in sync and tests both.
* **Payments:** no payment adapter; settlements stay `NOT_CONFIGURED`. Nothing is
  ever shown as paid.
* **Email/organization login:** not implemented; wallet sign-in only.
* **Organization switching:** a user acts for their first membership; a switcher
  is not implemented.
* **Vendor telematics connectors** (Geotab, Samsara, …) are not implemented; the
  generic REST/webhook/CSV adapters are.
* **Map basemap:** the journey view draws recorded GPS and the approved corridor as
  SVG without map tiles.
* **Rate limiting** is in-memory (single instance).
* **Deterministic measurements** are computed off-chain and submitted with hashes;
  the contract compares them but does not parse raw telemetry.
* **Measurement window** starts at the trip start recorded on-chain (consensus
  time), so readings logged before the carrier's `start_trip` transaction executes
  are excluded from SLA measurements.
* **Validator votes/identities** are not displayed (not exposed through the APIs used).
* **genvm-linter** 0.11.1rc2 is a pre-release (required for v0.4 runner contracts).
* **GenLayer Claude Code skill:** installed via `/plugin install genlayer-dev@genlayerlabs`
  in an interactive Claude Code session; this build read and followed the skill files
  directly from `genlayerlabs/skills` instead.
