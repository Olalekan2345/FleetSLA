# Privacy

Fleet data includes driver identities, customer addresses, routes, commercial
terms and cargo details. FleetSLA classifies everything before it can reach
GenLayer, where data is public and permanent.

| Data | Classification | On-chain? |
|---|---|---|
| Wallet addresses of shipper and carrier | PUBLIC | yes (identity of the parties) |
| SLA terms (full document) | HASH_ONLY | sha256 only |
| Condition titles, rules, judgment clauses, allowed domains | PUBLIC | yes (needed for adjudication) — the builder warns authors |
| Consequence amounts | HASH_ONLY by default | only if both parties opt in (`publishAmountsOnChain`) |
| SLA description, cargo requirements, route waypoints, destination coordinates, notes | PRIVATE_OFFCHAIN | covered by the terms hash only |
| Shipment manifest (reference, addresses, schedule, cargo) | HASH_ONLY | manifest sha256 |
| Driver names and references | PRIVATE_OFFCHAIN | never |
| Vehicle registrations | PRIVATE_OFFCHAIN | never |
| Evidence files | HASH_ONLY (default) | sha256 + party-written summary |
| Telemetry readings | PRIVATE_OFFCHAIN | aggregates (min/max/count) + input hash |
| Public web sources | PUBLIC | URL + summary |
| Dispute statements | PRIVATE_OFFCHAIN | statement hash only |
| Integration secrets / tokens | secret | never; AES-256-GCM at rest |

Guidance shown in the UI:

* Summaries are read by validators: write operational facts, not personal data.
* Driver events default to `PRIVATE_OFFCHAIN`.
* Image adjudication is limited to operational facts (signature present, seal
  intact, visible damage); the prompt forbids inferences about people.

Tenant isolation: users only see SLAs where one of their organizations is a
party, or that were proposed to their wallet and await acceptance. Tested in
`tests/unit/tenancy.test.ts`.
