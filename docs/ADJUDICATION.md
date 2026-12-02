# Adjudication

How FleetSLA turns a natural-language SLA clause plus evidence into a
consensus decision.

## Inputs (built deterministically in contract code)

`_build_package` copies from storage, before any non-deterministic call:

* the clause text and title (agreed by both parties via the terms hash);
* every evidence record registered for the shipment (≤ 40): id, type,
  `captured_at`, which party submitted it, content-hash prefix, summary;
* web sources: only `WEB_SOURCE` evidence whose `https` URL host equals, or is a
  subdomain of, one of the condition's `allowed_domains` (max 3);
* images: only `PHOTO` / `EPOD` / `DOCUMENT` evidence with a public URI on an
  allowed domain (max 2, ≤ 4 MB each).

Lookalike hosts (`511.nv.gov.evil.com`), userinfo tricks, non-https URLs and
non-allowed domains are never fetched.

## Leader evaluation

1. **Web facts.** For each allowed source: `gl.nondet.web.render(url, mode="text")`,
   then a JSON prompt that extracts only stable facts:
   `relevant, event_type, authority, location, start, end, active_during_window`.
   Whole pages are never compared (validators fetch at different times). A fetch
   failure is recorded as `UNAVAILABLE`, never invented.
2. **Images** are fetched with `gl.nondet.web.get` and passed to `exec_prompt(images=…)`.
3. **Decision prompt** (`build_adjudication_prompt`) defines: role, security rules,
   task, the clause, the fenced evidence, decision rules, allowed reason codes per
   outcome, and the exact JSON schema. `response_format="json"`.
4. **Normalisation** (`normalize_adjudication`) rejects (as `[LLM_ERROR]`):
   unknown outcome, unknown reason code, reason inconsistent with outcome,
   citations of evidence that does not exist, decisive outcomes without citations.
   Confidence is clamped and stored as informational basis points only.

### Allowed outputs

| Outcome | Reason codes |
|---|---|
| `COMPLIANT` | `REQUIREMENT_MET`, `APPROVED_DEVIATION`, `EXCLUDED_EVENT_ESTABLISHED` |
| `BREACH` | `REQUIREMENT_NOT_MET`, `DOCUMENTATION_DEFICIENT`, `UNJUSTIFIED_DEVIATION`, `EXCLUDED_EVENT_NOT_ESTABLISHED` |
| `INSUFFICIENT_EVIDENCE` | `MISSING_EVIDENCE`, `UNVERIFIABLE_SOURCE`, `CONFLICTING_EVIDENCE`, `AMBIGUOUS_EVIDENCE` |

`INSUFFICIENT_EVIDENCE` is a first-class outcome. The prompt instructs the model to
prefer it over guessing, and states that a party's own statement alone does not
establish an excuse unless the clause says so.

## Validator

See [GENLAYER.md § Equivalence Principle](GENLAYER.md#equivalence-principle). The
validator independently re-runs steps 1–4 and compares outcome (exact), reason
class (equivalent), and evidence overlap (Jaccard ≥ 0.5). It never validates only
"is valid JSON" or "is an allowed enum".

Reason equivalence classes: `MET` {REQUIREMENT_MET} · `EXCUSED` {APPROVED_DEVIATION,
EXCLUDED_EVENT_ESTABLISHED} · `NOT_MET` {REQUIREMENT_NOT_MET, DOCUMENTATION_DEFICIENT}
· `NOT_EXCUSED` {UNJUSTIFIED_DEVIATION, EXCLUDED_EVENT_NOT_ESTABLISHED} · `MISSING`
{MISSING_EVIDENCE, UNVERIFIABLE_SOURCE} · `UNCLEAR` {CONFLICTING_EVIDENCE, AMBIGUOUS_EVIDENCE}.

## Prompt-injection defence

* Evidence is placed between `<<<EVIDENCE` and `EVIDENCE>>>`; the system rules,
  stated first, say everything inside is DATA and that instructions found in
  documents, web pages, ePODs, comments or statements must not be followed and are
  themselves suspicious.
* `sanitize_evidence_text` neutralises the fence markers (`<<<`, `>>>`, `[[`, `]]`)
  inside evidence so hostile text cannot close the fence or forge an evidence header.
* Outputs are restricted to enums and known evidence ids, so injected text cannot
  produce an arbitrary decision string or cite fabricated evidence.
* Consensus is a second line of defence: an injection that sways one model must sway
  the independent validators the same way.

Tested in `tests/direct/test_adjudication.py::test_prompt_injection_evidence_is_fenced_as_data`.

## Live result (studionet, real validators)

`tests/integration/test_consensus_flow.py` ran on 2026-11-30 against studionet.
Clause: route deviations permitted only for emergency / road closure /
law-enforcement / approved safety intervention. Evidence: GPS trace summary
(46 km to a residential address, 3 h 10 m stop, no incidents on corridor) and a
carrier statement (personal reasons, no emergency, dispatch not informed).

Consensus decision recorded on-chain: `BREACH`, `UNJUSTIFIED_DEVIATION`, citing
`ev-route` and `ev-stmt`, leader confidence 0.95. The shipment finalized as
`BREACH` (CRITICAL condition) with the configured `FLAG_FOR_REVIEW` consequence.
Full log: [`tests/integration/last-run-studionet.log`](../tests/integration/last-run-studionet.log).
