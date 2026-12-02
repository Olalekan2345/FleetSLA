# FleetSLA

**Transport agreements that can understand the evidence.**

FleetSLA lets shippers and carriers agree measurable transport SLAs, collect
evidence from any fleet system, evaluate objective rules automatically, and settle
the judgment calls — *was this route deviation justified?*, *does this ePOD meet the
documentation requirement?* — through a GenLayer Intelligent Contract whose
validators must independently agree. Every decision is auditable down to the
evidence hashes it relied on.

* Deterministic conditions (time, temperature, geofence, corridor, counts) are
  compared in contract code — never by an LLM.
* Judgment clauses are adjudicated by GenLayer validator consensus, with
  `INSUFFICIENT_EVIDENCE` as a legitimate outcome.
* The overall result follows the decision policy written into the SLA.
* No demo data: the application starts empty and every number is derived from your records.

| | |
|---|---|
| Contract | `FleetSLARegistry` — [`contracts/fleet_sla.py`](contracts/fleet_sla.py) |
| Deployed | studionet `0xdf2a468e40996976f6d513CEa2c3F51c23bF6B0e` ([record](deployments/studionet.json)) · Testnet Bradbury `0xa37c2bFCF7Db8b0Ac2BA3B6C3B56dD2110836061` ([record](deployments/testnet-bradbury.json)) |
| Stack | Next.js 16 · React 19 · TypeScript · Tailwind 4 · Prisma 7 / PostgreSQL · GenLayerJS 2.2 · GenVM v0.4 runner |

## Prerequisites

* Node.js ≥ 20.9 (tested 24.14) and npm
* Python 3.12 (contract tooling)
* PostgreSQL 15+ (tested 17) — or an installed PostgreSQL to create a project-local cluster
* A browser wallet (MetaMask or any EIP-1193 wallet)
* Optional: `genlayer` CLI 0.40.3 for deployment (`npm install -g genlayer@0.40.3`); Docker only for a local Studio

## Quick start

```bash
# 1. install
npm install
npx prisma generate
python -m venv .venv
.venv/bin/pip install --pre -r requirements.txt          # Windows: .venv\Scripts\pip ...

# 2. configure
cp .env.example .env
#   set SESSION_SECRET and APP_ENCRYPTION_KEY (32 random bytes, base64 each)
#   set GENLAYER_CONTRACT_ADDRESS / NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS from deployments/studionet.json

# 3. database
npm run db:local:init       # optional: local cluster on 127.0.0.1:5433 (uses installed PostgreSQL binaries)
npm run db:migrate          # creates tables; inserts no data

# 4. run the app
npm run dev                 # http://localhost:3000
npm run chain:sync          # second terminal: transaction monitor / chain re-sync

# 5. GenLayer contract: lint and local tests (LLM + web mocked)
npm run contract:lint
npm run contract:test

# 6. full consensus on studionet (real validators, ~6 min)
npm run contract:test:integration

# 7. app tests and build
npm run lint && npm run typecheck && npm test && npm run build
```

### Contract deployment

```bash
genlayer account create --name fleetsla-deployer
genlayer network set studionet
FEES="$(genlayer estimate-fees --json 2>/dev/null)"
genlayer deploy --contract contracts/build/fleet_sla.deploy.py --fees "$FEES"   # npm run contract:build first
genlayer receipt <txHash>                    # must show FINISHED_WITH_RETURN
```

Then set the address in `.env` (both `GENLAYER_CONTRACT_ADDRESS` and
`NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS`) and rebuild the frontend. Public
testnet: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#3-public-testnet).

## How it works

1. **Shipper** drafts an SLA: parties, service period, route and delivery
   geofence, measurable conditions (metric + operator + threshold) and judgment
   clauses (reviewed and approved before saving), consequences, decision policy.
2. Shipper **proposes** it on GenLayer (terms hash + conditions).
3. **Carrier** signs in with the invited wallet, reviews, and **accepts** by signing
   the identical terms hash.
4. A **shipment** is created and the carrier **starts the trip**.
5. Both parties add **evidence** (uploads, CSV telemetry, REST pulls, signed
   webhooks, public web sources) and register each item's hash on-chain.
6. Carrier **submits delivery**; both parties **seal** evidence (or the evidence
   window lapses).
7. **Objective conditions**: FleetSLA computes measurements from registered
   evidence; the contract compares them against the rule.
8. **Judgment conditions**: GenLayer validators adjudicate; validators re-run the
   evaluation and must agree on outcome, reason class and cited evidence.
9. **Finalize**: the contract applies the SLA's decision policy → PASS, PARTIAL
   BREACH, BREACH or INSUFFICIENT EVIDENCE, plus triggered consequences.
10. **Dispute** within the dispute period, or **appeal** an adjudication through
    GenLayer's protocol. No administrator can override a recorded decision.

## Documentation

* [Architecture](docs/ARCHITECTURE.md)
* [GenLayer integration](docs/GENLAYER.md) — versions, Equivalence Principle, lifecycle, fees, appeals
* [Adjudication](docs/ADJUDICATION.md) — prompts, outputs, prompt-injection defence
* [Evidence model](docs/EVIDENCE_MODEL.md)
* [Security](docs/SECURITY.md) · [Privacy](docs/PRIVACY.md)
* [Integrations](docs/INTEGRATIONS.md)
* [Deployment](docs/DEPLOYMENT.md)
* [Testing and results](docs/TESTING.md)
* [Homepage](docs/LANDING.md) — landing page structure, brand assets, media rights
* Screenshots: [`docs/screenshots/`](docs/screenshots)

## Limitations

See [docs/TESTING.md § Remaining limitations](docs/TESTING.md#remaining-limitations).
