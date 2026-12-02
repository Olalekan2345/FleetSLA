# FleetSLA on GenLayer

## Why FleetSLA needs GenLayer

Most transport SLA terms are arithmetic: *was it delivered before 15:00*, *did the
cargo stay between 2 °C and 8 °C*. Those do not need AI or consensus and FleetSLA
never sends them to an LLM.

Some terms are not arithmetic. *"Route deviations are permitted when required by an
emergency, road closure, law-enforcement instruction, or approved safety
intervention."* Deciding that clause means reading a GPS trace, a carrier's
statement and perhaps a road authority's closure notice, and judging whether the
excuse is established. Today that is decided privately by one party, or by a
person both parties have to trust.

GenLayer lets that judgment be made by many independent validators running
different LLMs, each re-doing the evaluation and agreeing on the outcome before it
is recorded, with appeals if a party thinks they got it wrong. The decision, the
evidence it relied on (by hash) and the agreed terms are all on-chain and
auditable by both parties.

## What is deterministic and what is judged

| Decision | Where it is made | How |
|---|---|---|
| On-time / late, temperature range, geofence, route-corridor distance, transit duration, exception counts, seal flags, quantities | **Contract code** (`record_measurement` → `evaluate_rule`) | Measurement is computed off-chain from registered evidence (`src/lib/engine`), submitted with its source evidence ids and an input hash; the comparison against the agreed rule happens in plain contract code. No LLM. |
| Whether evidence is sufficient for a measurement | Engine + contract | `sample_count = 0` (no data, or a telemetry gap larger than the agreed maximum) yields `INSUFFICIENT_EVIDENCE`, never a pass. |
| Judgment clauses (excused deviations, force majeure, documentation adequacy, conflicting documents, image facts) | **GenLayer adjudication** (`request_adjudication`) | Leader + validators evaluate the clause against the evidence; consensus on stable fields (below). |
| Overall shipment result | **Contract code** (`finalize_shipment` → `compute_final_outcome`) | Business rule configured in the SLA (which severities make a full breach, how insufficient evidence is treated). The LLM never decides the overall rule. |
| Consequences | Contract code | Triggered per breached condition with the agreed consequence; amounts come from the SLA terms. |

## Contract

* Source: [`contracts/fleet_sla.py`](../contracts/fleet_sla.py) — `FleetSLARegistry`
* Runner header (single-file, v0.4 executor):
  ```python
  # v0.4.0
  # { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }
  ```
* API family: `import genlayer as gl`, `gl.contract.Contract`, `@gl.storage.allow`
  dataclasses, `gl.vm.run_nondet(leader, validator)`.

> **Docs vs. current runtime.** On 2026-11-30 several pages on docs.genlayer.com still
> showed the legacy v0.2 API (`from genlayer import *`, `gl.Contract`,
> `gl.vm.run_nondet_unsafe`, pin `py-genlayer:1jb45aa8…`). The official
> `genlayerlabs/skills` `genlayer-dev` plugin (updated 2026-11-23/25) states that
> Studio v0.123+ and Testnet Bradbury Phase 3 ship the **v0.4** runner and that new
> contracts must use the v0.4 API. FleetSLA follows the current runtime. Before
> deploying we verified the pin with the no-cost dry run
> `gen_getContractSchemaForCode` against studio.genlayer.com (schema returned).

### On-chain state (compact)

| Field | Type | Contents |
|---|---|---|
| `slas` | `TreeMap[str, SLA]` | parties (wallets), terms hash, status, windows, decision policy |
| `conditions` | `TreeMap[str, Condition]` | `sla_id/condition_id` → type, rule or clause, severity, consequence, allowed domains |
| `shipments` | `TreeMap[str, Shipment]` | manifest hash, lifecycle timestamps, seal flags, outcome, consequences, dispute |
| `evidence` | `TreeMap[str, Evidence]` | `shipment_id/evidence_id` → type, sha256, URI (public sources only), captured_at, ≤1500-char summary, submitter |
| `evidence_hash_index` | `TreeMap[str, str]` | duplicate-content guard |
| `results` | `TreeMap[str, ConditionResult]` | per-condition outcome, reason, cited evidence, observed values, input hash |

Raw telemetry, files, driver data and commercial details are never stored on-chain
(see [PRIVACY.md](PRIVACY.md)).

### Methods

| Method | Who | Effect |
|---|---|---|
| `create_sla` | shipper (sender) | proposes terms (hash + conditions) to a carrier wallet |
| `accept_sla(sla_id, terms_hash)` | designated carrier | must present the identical terms hash |
| `cancel_sla` | shipper, only while proposed | |
| `create_shipment` | either party, SLA active | |
| `start_trip`, `submit_delivery` | carrier | delivery time cannot be in the future |
| `register_evidence` | either party, before lock | rejects duplicate ids and duplicate content hashes |
| `close_evidence_collection` | each party seals; locks when both sealed or the evidence window passed | prevents both premature locking and deadlock |
| `record_measurement` | either party, after lock, deterministic conditions | contract compares against the rule |
| `request_adjudication` | either party, after lock, judgment conditions | GenLayer consensus |
| `finalize_shipment` | either party, all conditions evaluated | applies the SLA decision policy |
| `open_dispute`, `propose_resolution` | parties | outcome changes only if **both** sign identical resolutions |
| `get_sla`, `get_shipment`, `get_adjudication`, `get_status`, `get_counts` | views | |

There is **no administrator** and no method that can overwrite a recorded result.

## Equivalence Principle

`request_adjudication` uses a custom leader/validator pair with `gl.vm.run_nondet`
(details in [ADJUDICATION.md](ADJUDICATION.md)):

* **Leader** fetches allowed web sources (`gl.nondet.web.render`, `mode="text"`),
  extracts *stable facts* from each with a JSON prompt, fetches up to two images,
  and asks for a strict-JSON decision.
* **Validator** does not trust the leader. It re-runs the entire evaluation itself
  (same clause, same evidence, its own fetch of the same sources) and agrees only if:
  * `outcome` matches **exactly**;
  * `reason_code` is in the **same equivalence class** (e.g. `APPROVED_DEVIATION` ≡
    `EXCLUDED_EVENT_ESTABLISHED`, but not ≡ `REQUIREMENT_MET`);
  * cited evidence overlaps materially (Jaccard ≥ 0.5) for decisive outcomes;
  * the leader cites only evidence that exists and its reason is consistent with its outcome.
* Summary wording and confidence are never compared.
* Leader errors: deterministic errors must match exactly; transient errors agree
  only if both are transient; LLM errors always disagree (forces rotation).

An ambiguous case where honest validators split produces no consensus — the
transaction does not execute and nothing is recorded — rather than false certainty.

## Networks and versions

| Item | Value |
|---|---|
| App network (default) | **studionet** (GenLayer Studio Network, chain id 61999, `https://studio.genlayer.com/api`) |
| Contract address (studionet) | `0xdf2a468e40996976f6d513CEa2c3F51c23bF6B0e` — see [`deployments/studionet.json`](../deployments/studionet.json) |
| Contract address (Testnet Bradbury) | `0xa37c2bFCF7Db8b0Ac2BA3B6C3B56dD2110836061` — see [`deployments/testnet-bradbury.json`](../deployments/testnet-bradbury.json) |
| GenVM | genvm-manager `v0.6.0-rc14`, executor v0.4 (Studio v0.123, Consensus v0.6) |
| genlayer CLI | 0.40.3 |
| genlayer-js | 2.2.0 |
| genlayer-py | 0.19.2 |
| genlayer-test | 0.30.2 |
| genvm-linter | 0.11.1rc2 (pre-release required for v0.4 runner contracts) |

**Public testnet.** The same deploy artifact is deployed on **Testnet Bradbury**
(chain id 4221): consensus `ACCEPTED`, `MAJORITY_AGREE`, `FINISHED_WITH_RETURN`
(2026-12-01). Testnet Clarke was not used: its GenLayer node RPC was not published.

The app's default network remains **studionet** because, on 2026-12-01, Bradbury's
public endpoint (`rpc.testnet-chain.genlayer.com`) serves only the EVM chain RPC: it
rejects GenLayer read methods (`gen_call`, `gen_getContractSchema`), and the node
RPC hostname referenced by the genlayer-dev skill (`rpc-bradbury.genlayer.com`) does
not resolve. Writes work, but FleetSLA's chain sync needs contract reads. To run
the app on Bradbury once a GenLayer node RPC is available, set
`GENLAYER_NETWORK=testnetBradbury`, `GENLAYER_RPC_URL=<node rpc>`, the
`NEXT_PUBLIC_*` equivalents, and the Bradbury contract address. All network values
live in [`config/networks.ts`](../config/networks.ts).

### Deploy size limit and the deploy artifact

Bradbury's consensus contract rejects deploy transactions above roughly
**38.5 KB of contract code** (gas estimation reverts with empty data; bisected with
`eth_estimateGas` on 2026-12-01: 38 500 bytes passed, 39 000 failed). The readable
source is ~52 KB, and GenVM rejects deflate-compressed multi-file packages
(`invalid_contract runner malformed`, verified with Studio's
`gen_getContractSchemaForCode`; only stored zips load).

FleetSLA therefore deploys `contracts/build/fleet_sla.deploy.py` (37.2 KB), produced
by [`scripts/build_contract.py`](../scripts/build_contract.py). The build changes form
only — docstrings and comments are removed through the AST, indentation becomes one
space, and type annotations are dropped from private helpers (public method
annotations, which define the contract schema, and storage annotations are kept).
It embeds the source's sha256. CI fails if the artifact is stale or exceeds
37.5 KB, and runs the full direct-mode suite against both the source and the
artifact (`FLEETSLA_CONTRACT=build`). Note: a blank line must separate the
`# { "Depends": … }` header from any other leading comment, or GenVM treats the
comment as part of the runner header.

## Transaction lifecycle in FleetSLA

All writes are signed by the user's own wallet (GenLayerJS with the injected
EIP-1193 provider). The server never holds user keys.

1. **Preparing** — the app builds the exact call server-side (`/api/.../chain`), with
   authorisation and tenant checks.
2. **Fees** — `estimateTransactionFeesForWrite` simulates the call and sizes the fee
   deposit (Studio v0.123+ is not gasless; unused deposit is refunded).
3. **Awaiting wallet approval** → **Submitted** — the hash is registered with
   `/api/tx`. The server re-reads the transaction from the network and verifies
   sender = signed-in wallet, recipient = FleetSLA contract, method = claimed method.
4. **Processing / Consensus pending** — `lifecycle.state = processing`.
5. **Decided** — `ACCEPTED` or `UNDETERMINED`.
6. **Execution result is checked separately**: only `FINISHED_WITH_RETURN` counts as
   success. An `ACCEPTED`/`FINALIZED` transaction with `FINISHED_WITH_ERROR` changes
   nothing and FleetSLA records it as *Execution failed*.
7. Business state is updated by re-reading the contract (chain wins), exactly once
   (`effectsAppliedAt` claim), and an audit event with the tx hash is appended.

## Appeals

FleetSLA does not implement its own appeal layer. A party can appeal an
adjudication through GenLayer's Optimistic Democracy from the adjudication page
(`client.getAppealCharge` → `client.appealTransaction`), paying the protocol's
appeal bond from their wallet. The appeal tx hash is recorded in the audit trail.
FleetSLA does not show validator identities or votes.

## Fees

Fees are never hardcoded. Browser writes use `estimateTransactionFeesForWrite`;
CLI deployment used `genlayer estimate-fees --json` and `--fees`. Integration tests
quote fees per write from the network.

## Deployment procedure

See [DEPLOYMENT.md](DEPLOYMENT.md). Summary:

```bash
npm install -g genlayer@0.40.3
genlayer account create --name fleetsla-deployer
genlayer network set studionet
FEES="$(genlayer estimate-fees --json 2>/dev/null)"
genlayer deploy --contract contracts/build/fleet_sla.deploy.py --fees "$FEES"   # npm run contract:build first
genlayer receipt <txHash>   # confirm txExecutionResultName = FINISHED_WITH_RETURN
genlayer call <address> get_counts
```
