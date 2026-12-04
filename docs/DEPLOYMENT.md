# Deployment

No real credentials are included anywhere in this repository. Copy
`.env.example` to `.env` and fill in your own values.

## 1. Local setup

Prerequisites: Node.js ≥ 20.9 (tested with 24.14), Python 3.12, PostgreSQL 15+
(tested with 17), Git.

```bash
npm install
npx prisma generate
python -m venv .venv
# Windows: .venv\Scripts\pip install --pre -r requirements.txt
.venv/bin/pip install --pre -r requirements.txt
```

### Database

Either point `DATABASE_URL` at any PostgreSQL database, or create a project-local
cluster with an existing PostgreSQL installation (no Docker, does not touch a
system PostgreSQL service):

```bash
npm run db:local:init        # .data/pg on 127.0.0.1:5433, databases fleetsla + fleetsla_test
npm run db:migrate           # prisma migrate deploy — creates tables only, inserts nothing
```

### Secrets

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # APP_ENCRYPTION_KEY
```

### Run

```bash
npm run dev            # http://localhost:3000
npm run chain:sync     # (separate terminal) transaction monitor + chain re-sync worker
```

You need a browser wallet (MetaMask or any EIP-1193 wallet). On first sign-in the
app adds the GenLayer network to the wallet.

## 2. GenLayer Studio

### Hosted studionet (what FleetSLA is deployed to)

```bash
npm install -g genlayer@0.40.3
genlayer account create --name fleetsla-deployer      # prompts for a keystore password
genlayer account use fleetsla-deployer
genlayer network set studionet
FEES="$(genlayer estimate-fees --json 2>/dev/null)"    # Studio v0.123+ is not gasless
echo "$FEES"                                          # must be one JSON object
genlayer deploy --contract contracts/build/fleet_sla.deploy.py --fees "$FEES"   # npm run contract:build first
genlayer receipt <txHash> --stdout --stderr            # require txExecutionResultName: FINISHED_WITH_RETURN
genlayer call <contractAddress> get_counts             # { slas: 0, shipments: 0 }
```

Write the values returned by the real deployment to `deployments/studionet.json`
and set `GENLAYER_CONTRACT_ADDRESS` and `NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS`.
Never invent an address.

Studionet needs no funding, but every write carries a fee deposit (partly
refunded). In MetaMask, if a write is refused for insufficient funds, use the
Studio faucet (studio.genlayer.com) for the connected account.

### Local Studio (Docker)

```bash
genlayer init           # downloads and configures local Studio (Docker required)
genlayer up
genlayer network set localnet
# then deploy as above; set GENLAYER_NETWORK=localnet
```

## 3. Public testnet

Status on 2026-12-01: **deployed to Testnet Bradbury** —
`0xa37c2bFCF7Db8b0Ac2BA3B6C3B56dD2110836061`, tx
`0x719107ac32b0b4bbdb53feb94e78c8db1a8d5a6ebc5be9fd30a84e3cab8722f2`
(`ACCEPTED`, `MAJORITY_AGREE`, `FINISHED_WITH_RETURN`; fee ≈ 0.0043 GEN). Record:
[`deployments/testnet-bradbury.json`](../deployments/testnet-bradbury.json).

* **Testnet Clarke** is the recommended public testnet for contract testing, but its
  GenLayer node RPC (required for reads) had not been published.
* **Testnet Bradbury** (Phase 3, v0.4 runner, chain id 4221) needs a funded account.
  The faucet (https://testnet-faucet.genlayer.foundation) uses a browser challenge
  and must be claimed by a person.
* Bradbury rejects deploys above ~38.5 KB of code, so always deploy the build
  artifact `contracts/build/fleet_sla.deploy.py` (`npm run contract:build`), never
  the readable source directly. See [GENLAYER.md](GENLAYER.md#deploy-size-limit-and-the-deploy-artifact).
* The public endpoint `rpc.testnet-chain.genlayer.com` accepts transactions but not
  GenLayer reads (`gen_call`). `genlayer call` and the FleetSLA app's chain sync need
  a GenLayer node RPC; set it as `GENLAYER_RPC_URL` / `NEXT_PUBLIC_GENLAYER_RPC_URL`
  when available. Until then the app runs on studionet.

To deploy to Bradbury:

```bash
genlayer network set testnet-bradbury
genlayer account                                   # copy the address
# claim GEN at https://testnet-faucet.genlayer.foundation, then:
genlayer account                                   # confirm balance
FEES="$(genlayer estimate-fees --json 2>/dev/null)"
genlayer deploy --contract contracts/build/fleet_sla.deploy.py --fees "$FEES"   # npm run contract:build first
genlayer receipt <txHash>                          # FINISHED_WITH_RETURN required
```

Record the result in `deployments/testnet-bradbury.json` (same fields as
`deployments/studionet.json`) and set `GENLAYER_NETWORK=testnetBradbury`,
`NEXT_PUBLIC_GENLAYER_NETWORK=testnetBradbury` and the address variables.
Both parties' wallets will need testnet GEN for fees.

## 4. Frontend / backend deployment

FleetSLA is one Next.js application (UI + API). Any Node host works
(`npm run build && npm start`), e.g. a container platform or a VM.

* Build-time variables: `NEXT_PUBLIC_GENLAYER_NETWORK`,
  `NEXT_PUBLIC_GENLAYER_CONTRACT_ADDRESS`, optional `NEXT_PUBLIC_GENLAYER_RPC_URL`.
* Runtime variables: everything in `.env.example`.
* Set `APP_URL` to the public HTTPS origin (it is bound into the sign-in message).
* Run `npm run chain:sync` as a second long-running process (or a scheduled
  `npm run chain:sync -- --once`).
* Run more than one app instance only after replacing the in-memory rate limiter
  with a shared store.

### Vercel

The production deployment is a Vercel project connected to the GitHub repository
(pushes to `main` deploy to production). Vercel runs `npm run vercel-build`
(`scripts/vercel-build.mjs`): production builds apply pending migrations with
`prisma migrate deploy` over `DATABASE_URL_UNPOOLED`, then build. The database is a
Neon Postgres from the Vercel Marketplace, which sets `DATABASE_URL` (pooled, used
by the app) and `DATABASE_URL_UNPOOLED` (direct, used by migrations).

Evidence files: Vercel has no persistent disk, so production uses
`EVIDENCE_STORAGE=database` — files are stored privately in the `EvidenceObject`
table (content-addressed `<orgId>/<sha256>`, rows immutable by trigger) — with
`EVIDENCE_MAX_BYTES=4194304`, because Vercel rejects request bodies above 4.5 MB.
For large volumes use `EVIDENCE_STORAGE=s3` (section 6). Switching adapters does
not move existing files: `db://` references are only readable while
`EVIDENCE_STORAGE=database`, so copy them across before switching. The local
filesystem adapter is refused on Vercel.

The `chain:sync` worker does not run on Vercel; transactions are still confirmed
while a user's page polls `/api/tx/<hash>`.

## 5. Database deployment

Use a managed PostgreSQL (15+). Apply migrations on each release:

```bash
DATABASE_URL=... npx prisma migrate deploy
```

Migrations create schema and the append-only audit triggers; they insert no rows.
Back up the database: it holds private, off-chain data that is not recoverable
from the chain (only hashes are on-chain).

## 6. Object storage

```
EVIDENCE_STORAGE=s3
S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com   # or MinIO / AWS endpoint; empty for AWS default
S3_REGION=auto                                           # e.g. us-east-1 for AWS
S3_BUCKET=fleetsla-evidence
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true                                 # MinIO / R2
```

Keep the bucket private. Objects are written at `<orgId>/<sha256>`. Enable bucket
versioning or object lock if your retention policy requires it. Only set
`EVIDENCE_PUBLIC_BASE_URL` if you deliberately publish evidence images marked
PUBLIC for validators to view.
