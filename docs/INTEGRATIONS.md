# Integrations

All sources implement `EvidenceProvider<Input>` (`src/lib/evidence/providers.ts`)
and produce `NormalizedEvidence` (type, source, bytes to hash/store, metadata,
telemetry readings, optional public URI, suggested summary).

| Provider | Status | How |
|---|---|---|
| Manual upload | implemented | shipment → Evidence → Upload file / Written record |
| CSV import | implemented | shipment → Evidence → Import telemetry CSV |
| Generic REST telemetry | implemented | Integrations → REST endpoint; `POST /api/integrations/:id/pull {shipmentId}` |
| Signed webhook | implemented | Integrations → Signed webhook; `POST /api/webhooks/:id` |
| Public web source | implemented | shipment → Evidence → Public web source (fetched by validators, not by the server) |
| Geotab, Samsara, other vendor APIs | **not implemented** | build a provider that maps vendor payloads onto `NormalizedEvidence` |

## CSV format

```
timestamp,temperature_c,lat,lng
2026-03-01T08:00:00Z,4.1,39.5296,-119.8138
1772352900,4.3,,
```

`timestamp` (ISO-8601 or unix seconds) is required; temperature and/or lat+lng
per row. Aliases: `time`, `recorded_at`, `temp_c`, `temperature`, `latitude`,
`lon`, `longitude`. Invalid rows are counted and skipped.

## REST telemetry

Endpoint must be public HTTPS and return either CSV (as above) or
`{"readings":[{"timestamp": "...", "temperature_c": 4.1, "lat": .., "lng": ..}]}`.
An optional bearer token is stored encrypted. The exact bytes received are hashed
and stored as the evidence file.

## Webhook

Headers:

```
X-FleetSLA-Timestamp: <unix seconds>
X-FleetSLA-Signature: v1=<hex HMAC_SHA256(secret, "<timestamp>.<raw body>")>
X-FleetSLA-Delivery: <unique id, 6-128 chars>
```

Body:

```json
{
  "shipment_id": "shp-…",
  "evidence_type": "TEMPERATURE_READING",
  "captured_at": "2026-03-01T09:00:00Z",
  "summary": "Logger export, unit TL-44",
  "readings": [{ "timestamp": "2026-03-01T09:00:00Z", "temperature_c": 4.2 }],
  "data": {}
}
```

Example sender (Node):

```js
import { createHmac, randomUUID } from "node:crypto";
const body = JSON.stringify(payload);
const ts = Math.floor(Date.now() / 1000);
const sig = createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex");
await fetch(`${APP_URL}/api/webhooks/${INTEGRATION_ID}`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-fleetsla-timestamp": String(ts), "x-fleetsla-signature": `v1=${sig}`, "x-fleetsla-delivery": randomUUID() },
  body,
});
```

Responses: `202` accepted, `200 {"status":"duplicate"}` for a repeated delivery id,
`401` bad signature/timestamp, `404` unknown webhook or shipment not visible to the
integration's organization, `409` evidence collection locked.

Integration evidence is stored as submitted by the integration; a member of the
owning organization registers it on-chain from their own wallet.
