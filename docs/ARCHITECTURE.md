# Architecture

```
                          User (shipper / carrier / fleet operator / reviewer)
                                              │
                                     browser wallet (EIP-1193)
                                              │
                                              ▼
                              FleetSLA Frontend (Next.js 16, React 19)
                       server components · client forms · GenLayerJS (signing)
                                              │
                                              ▼
                       Application API (Next.js route handlers, src/app/api)
             auth · tenant checks · validation · rate limits · idempotency · audit
                       ┌──────────────────────┴──────────────────────┐
                       ▼                                             ▼
              PostgreSQL (Prisma 7)                       Evidence Storage
      orgs, users, SLAs, shipments, evidence        local FS (dev) · S3-compatible
      metadata, telemetry, audit (append-only),     (S3, R2, MinIO …), content-
      cached chain state, tx monitor                addressed by sha256
                       │
                       ▼
                 GenLayerJS (server: reads, tx verification; browser: wallet-signed writes)
                       │
                       ▼
             FleetSLA Intelligent Contract — FleetSLARegistry (contracts/fleet_sla.py)
                       │
                       ▼
                 GenLayer Validators (leader + independent validators, real LLMs)
                       │
                       ▼
                 Consensus Decision → recorded result → chain sync → UI / audit trail
```

## Responsibilities

| Layer | Owns | Never owns |
|---|---|---|
| Browser | rendering, form state, **signing** with the user's wallet | keys of other parties, final state |
| API | authentication (wallet sign-in), authorisation, tenant isolation, evidence ingestion & hashing, building contract calls, tx verification, audit | user private keys, authority over decisions |
| PostgreSQL | operational metadata, private data (drivers, statements, descriptions), telemetry readings, cached chain state | the authoritative SLA acceptance, adjudications or outcomes |
| Evidence storage | original files | anything on-chain |
| Contract | accepted terms hash, participants, condition definitions, evidence hashes/refs, deterministic comparisons, adjudications, final outcome, disputes | raw evidence, private data |
| Validators | judgment of interpretive clauses | arithmetic, business rules |

## Source layout

```
contracts/fleet_sla.py         Intelligent Contract
config/networks.ts, genlayer.ts network catalogue + runtime config (single source)
prisma/schema.prisma            data model; migrations insert no data
src/app/(app)/…                 pages: overview, slas, shipments, evidence, adjudications, disputes, integrations, settings
src/app/api/…                   route handlers
src/lib/engine/                 deterministic SLA engine (metrics, geo, measure, rule mirror)
src/lib/evidence/               evidence model + provider adapters (manual, CSV, REST, webhook, web source)
src/lib/storage/                StorageAdapter: LocalFsStorage, S3CompatibleStorage
src/lib/chain/                  read client, tx classification, monitor (idempotent effects), sync (chain wins)
src/lib/security/               SSRF, webhook HMAC, upload validation, AES-GCM secrets, rate limiting
src/lib/payments/               PaymentAdapter (NOT_CONFIGURED by default), settlement status rules
src/lib/services/               business logic used by routes and pages
scripts/chain-sync.ts           background monitor + periodic re-sync worker
tests/direct, tests/integration Python contract tests (direct mode, full consensus)
tests/unit                      TypeScript unit + tenant isolation tests
tests/e2e                       browser end-to-end flow against a live network
```

## Synchronisation model

* **Write path:** UI → API builds the exact call → wallet signs → `/api/tx` registers
  and verifies the hash → monitor polls → on verified execution success, re-read
  the entity from the contract and overwrite the cache → audit event.
* **Idempotency:** `ChainTransaction.hash` is the primary key; effects are applied
  under an atomic `effectsAppliedAt IS NULL` claim; API mutations accept an
  `Idempotency-Key` header; webhook deliveries are unique per integration.
* **Retry:** the monitor uses exponential backoff on `attempts`; transactions never
  found after 20 attempts are marked `NOT_FOUND`.
* **Conflict rule:** chain wins. `syncSla`/`syncShipment` overwrite cached columns;
  an evidence record whose local hash differs from the on-chain hash is marked `REJECTED`.
* `npm run chain:sync` runs the monitor + periodic re-sync; the UI also triggers a
  check whenever it polls a transaction.

## Roles

Organization members have one of `ADMIN`, `OPERATIONS_MANAGER`, `FLEET_OPERATOR`
(write) or `REVIEWER` (read-only). Party roles (shipper / carrier) come from the SLA
and are bound to wallet addresses on-chain. There is no global administrator.
