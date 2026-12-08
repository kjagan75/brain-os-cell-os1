# A1.1 — Real evidence-based learning

## Objective

Prove that the A1.0 feedback-learning lifecycle can use a real external evidence source rather than a deterministic validator test double. This is a small end-to-end application slice, not a separate intelligence engine.

## First application: Ireland population fact-check

The bounded task is to verify Ireland's annual total population for a specified year using the World Bank Indicators API, indicator `SP.POP.TOTL`, in the World Development Indicators dataset.

The World Bank documents the v2 API and its JSON response format at:
- https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
- https://datahelpdesk.worldbank.org/knowledgebase/articles/898581

The resolver constructs one fixed HTTPS endpoint. Country, indicator and host are constants in the adapter; callers cannot supply arbitrary URLs. Redirects are rejected, requests have a bounded timeout, and response shape, country, indicator, year and numeric value are checked.

## Shared BRAIN-OS lifecycle

1. A user asks a question through the shared chat application.
2. An initial provider answer without the required structured claim remains a hypothesis.
3. User feedback is stored by A1.0 as a scoped observation, never as evidence.
4. A proposed correction contains a structured claim:
   - `claimType: world-bank-ireland-population`
   - `countryCode: IRL`
   - `indicatorCode: SP.POP.TOTL`
   - `year`
   - `value`
5. The A1.1 resolver fetches the relevant observation from the official World Bank API.
6. The verifier checks the fixed HTTPS origin and exact endpoint, source identity, observation country/indicator/year, numeric value and SHA-256 integrity digest.
7. The deterministic task evaluator requires the question to identify Ireland, population, World Bank and the same year.
8. Only a matching source observation and passing evaluation can be promoted through the existing A1.0 validation gate. A mismatch, missing observation, resolver error or unsupported claim remains a hypothesis.
9. The corrected human-readable answer is stored in the same E004.1P memory. A fresh chat adapter then reopens the database and proves exact validated reuse without another provider call.

The structured claim supplied to the verifier is separate from the human-readable answer stored and returned to the user. The validator generates a canonical answer directly from the verified value; a caller-supplied answer that differs from this canonical text cannot be promoted.

## Run

- Unit/integration tests: `npm run test:brain-os-ingestion`
- Live end-to-end demonstration: `npm run brain-os:demo:a11`

The live demonstration fetches the source observation once to form a candidate and the validator fetches it again independently before promotion. Its initial answer is a deterministic provider fixture, not a live Qwen response; this isolates evidence validation and memory learning from model answer quality. It prints the actual request, initial result, feedback reference, structured claim, source snapshot, learning result and post-restart runtime result.

## Evidence and limits

- This increment uses one primary external dataset, not multi-source triangulation.
- The task evaluator is deterministic and specific to Ireland's population series; it does not understand arbitrary natural-language claims.
- The SHA-256 digest detects mutation of the retrieved snapshot in the validation path; it is not a digital signature from the World Bank.
- HTTPS host validation and fixed URL construction reduce source substitution and SSRF risk; they do not constitute formal publisher attestation or source pinning.
- The World Bank population series is a midyear estimate. It is not the same measure as Ireland's census count. A1.1 must preserve this distinction in the answer and its provenance.
- A passing live run proves the bounded data acquisition and learning path at that time. It does not prove broad reasoning, translation, coding intelligence, multi-source truth resolution or AGI.
- No LLM fine-tuning occurs. The shared BRAIN-OS runtime learns by retaining independently validated knowledge revisions.

## Security

- Fixed host, country and indicator; no user-controlled URL.
- HTTPS only; redirects rejected.
- Bounded request timeout and strict year/value validation.
- Candidate text is parsed as data, never executed.
- Feedback comment is not sent to the evidence resolver or verifier.
- Existing application/principal/partition scope controls remain in force.
- Failed or unavailable evidence fails closed to hypothesis.
