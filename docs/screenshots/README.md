# Screenshots

Captured automatically by `tests/e2e/full-flow.ts` against studionet (real
GenLayer consensus). Files 01–09 are from the 2026-12-02 run against the
redeployed contract; 10–17 are produced by a complete run (the last complete run,
2026-12-01, is recorded in `tests/e2e/last-run-result.json`) and are missing until
the E2E flow is re-run on a healthy studionet. Organizations named "(fixture)" exist only in the
isolated e2e database.

| File | Flow step |
|---|---|
| 01-signin.png | Wallet sign-in |
| 02-onboarding.png | First-run onboarding |
| 03-overview-empty.png | Overview empty state (no demo data) |
| 04-slas-empty.png | SLA list empty state |
| 05-sla-builder.png | SLA builder: deterministic rule + judgment clause review |
| 06-sla-draft.png | Draft SLA before proposal |
| 07-carrier-invitation.png | Carrier sees the proposed SLA |
| 08-carrier-review-conditions.png | Carrier reviews conditions before accepting |
| 09-sla-active-contract.png | Accepted SLA — on-chain record tab |
| 10-shipment-evidence.png | Evidence register with hashes, registered on-chain |
| 11-shipment-telemetry.png | Temperature telemetry against the agreed band |
| 12-conditions-preview.png | Evidence locked, measurement preview |
| 13-conditions-evaluated.png | Contract-rule PASS and GenLayer BREACH |
| 14-settlement.png | Final result and triggered consequence |
| 15-adjudication-detail.png | Adjudication: clause, decision, cited evidence, transaction |
| 16-overview-populated.png | Overview metrics derived from real records |
| 17-audit-trail.png | Append-only audit trail with transaction hashes |
