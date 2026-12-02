# Evidence model

## Record

| Field | Meaning |
|---|---|
| `evidence_id` | `Evidence.id` (internal) and `evidenceKey` (on-chain id, `ev-<type>-<hash12>`) |
| `shipment_id` | owning shipment |
| `type` | one of the types below |
| `source` | provider: `manual_upload`, `csv_import`, `rest_telemetry`, `webhook`, `web_source` |
| `source_reference` | filename, endpoint URL, webhook delivery id, or public URL |
| `captured_at` | when the fact was captured (from the document / device) |
| `received_at` | when FleetSLA received it |
| `content_hash` | SHA-256 of the exact bytes received (hex, no 0x) |
| `mime_type`, `size_bytes` | validated by magic bytes, size-limited |
| `metadata` | structured facts used by metrics (`deliveredAt`, `pickedUpAt`, `quantity`, `sealIntact`) |
| `verification_state` | `RECEIVED` → `HASH_VERIFIED` → `REGISTERED_ON_CHAIN` (or `REJECTED` if the on-chain hash differs) |
| `submitter` | user + wallet (or `system:integration:<id>` for integration ingests) |
| `storage_reference` | `local://<org>/<sha256>` or `s3://<bucket>/<org>/<sha256>` |
| `classification` | `PUBLIC`, `HASH_ONLY`, `PRIVATE_OFFCHAIN` |
| `summary` | ≤ 1500 chars, written by the party; what validators read |

## Types

`GPS_POINT`, `ROUTE_TRACE`, `TEMPERATURE_READING`, `DELIVERY_TIMESTAMP`,
`PICKUP_TIMESTAMP`, `EPOD`, `PHOTO`, `DOCUMENT`, `SEAL_EVENT`, `DRIVER_EVENT`,
`VEHICLE_EVENT`, `EXCEPTION_EVENT`, `APPROVAL_EVENT`, `TELEMETRY_SUMMARY`,
`WEB_SOURCE`, plus `CARRIER_STATEMENT` (a party's written account, which the
adjudicator weighs as a claim, not a fact).

## What goes on-chain

`register_evidence(shipment_id, evidence_id, type, content_hash, uri, captured_at, summary)`

* `uri` is non-empty only for `PUBLIC` evidence (web sources, or images when
  `EVIDENCE_PUBLIC_BASE_URL` is configured and the party chose PUBLIC).
* `summary` is empty for `PRIVATE_OFFCHAIN` evidence.
* Telemetry readings never go on-chain; only aggregates (min/max/sample count)
  in `record_measurement`, plus an input hash over the evidence hashes used.

## Integrity

* Files are stored content-addressed; the storage key is the hash.
* Before registration and on every download, the stored bytes are re-hashed and
  compared with the recorded hash.
* The contract rejects a second evidence record with the same content hash on
  the same shipment, and rejects all new evidence after the evidence lock.

## Telemetry

CSV / REST / webhook readings are parsed into `TelemetryReading` rows
(`TEMPERATURE` or `GPS`). Malformed rows are counted and ignored, never guessed.
Only readings belonging to evidence registered on-chain are used in measurements.
