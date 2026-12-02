# Security

## Identity and authentication

* Wallet sign-in: server issues a single-use nonce (5-minute TTL) inside an
  EIP-4361-style message bound to the app domain and chain id; the user signs with
  `personal_sign`; the server verifies with viem and consumes the nonce.
* Sessions: HS256 JWT in an httpOnly, SameSite=Lax cookie (Secure in production), 12 h.
* FleetSLA never asks for private keys or recovery phrases and never holds user keys.
  All contract writes are signed in the user's wallet.

## Authorisation and tenancy

* Every SLA/shipment query is filtered by `slaVisibilityWhere` / `shipmentVisibilityWhere`.
* Writes require a write role (`ADMIN`, `OPERATIONS_MANAGER`, `FLEET_OPERATOR`) in a
  party organization; `REVIEWER` is read-only.
* On-chain, the contract enforces party identity by `gl.message.sender_address`
  independently of the app.

## API protections

| Control | Where |
|---|---|
| Schema validation (zod) on every body | routes + `src/lib/sla/schema.ts` |
| Rate limiting (per user / IP) | `src/lib/security/rate-limit.ts` (in-memory; use Redis for multiple instances) |
| Idempotency keys | `withIdempotency` (`IdempotencyRecord`), tx hash primary keys, webhook delivery ids |
| Signed webhooks | HMAC-SHA256 over `timestamp.body`, 5-minute tolerance, constant-time compare |
| Upload validation | MIME allowlist + magic-byte sniffing, markup rejection, size limit (`EVIDENCE_MAX_BYTES`) |
| SSRF protection | https only, no credentials/IP literals/internal names/non-default ports, DNS resolution with private-range blocking (v4, v6, mapped, NAT64), redirects refused, size and time limits |
| Tx registration | the server re-reads each hash and checks sender, recipient contract and method |
| Secrets at rest | AES-256-GCM (`APP_ENCRYPTION_KEY`) |
| Audit log | append-only, enforced by PostgreSQL triggers |
| Headers | nosniff, frame DENY, strict referrer, restrictive permissions policy; evidence downloads served with a sandbox CSP |

## Contract security

Checked by `genvm-lint` (gate: `scripts/contract-lint.mjs`) and direct-mode tests.

| Threat | Mitigation |
|---|---|
| Unauthorized state changes | every write checks the sender's party role; carrier-only and shipper-only methods |
| Participant impersonation | identities are wallet addresses from `gl.message.sender_address` |
| Terms swapped after proposal | carrier must accept by submitting the identical terms hash |
| Duplicate evidence | unique evidence id and unique content hash per shipment |
| Evidence replacement after lock | no updates exist; registration closed once locked |
| Premature / never-ending lock | two-party seal, or either party after the evidence window |
| Duplicate adjudication / measurement | one result per condition; requests for evaluated conditions revert |
| Malformed LLM output | strict normalisation; `[LLM_ERROR]` reverts and forces validator disagreement |
| Prompt injection in evidence | data fencing, marker neutralisation, enum-only outputs, consensus (see ADJUDICATION.md) |
| Untrusted web content | allowed-domain list per condition, https only, stable-fact extraction, failure recorded as UNAVAILABLE |
| Admin override | no admin role; disputes require both parties to sign identical resolutions; appeals use the protocol |

## Known limitations

* The in-memory rate limiter is per-process.
* Deterministic measurements are computed off-chain from evidence whose hashes are
  on-chain; the counterparty can recompute them from the same files and dispute.
  The contract does not itself parse raw telemetry.
* Judgment depends on evidence summaries written by the parties; the counterparty
  sees every summary and can add rebuttal evidence before the lock.
