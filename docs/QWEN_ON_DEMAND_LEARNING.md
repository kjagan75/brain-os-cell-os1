# BRAIN-OS On-Demand Knowledge Acquisition — Qwen First

**Status:** Approved direction; implementation plan on branch `qwen-on-demand-learning`.
**Date:** 2026-12-08

## Objective

Move from bulk language-corpus/dictionary-first acquisition to a general-purpose, BRAIN-OS-first knowledge loop. BRAIN-OS checks its own shared knowledge before consulting an external model. If the required knowledge is absent or insufficient, it asks a replaceable provider (Qwen first), evaluates the response, makes it available to the current task, and retains only appropriately classified knowledge for later reuse.

This is a capability of the existing BRAIN-OS cognitive architecture. It is not a separate language engine, a second knowledge database, or an LLM wrapper.

## Required request lifecycle

1. **Understand:** The existing BRAIN-OS input and cognitive path interprets the request and identifies the information/capability needed.
2. **Check OS memory first:** Search working memory and the existing shared persistent knowledge store (E004.1P and its current retrieval interfaces). Search exact and related concepts, not only exact text.
3. **Assess sufficiency:** Check relevance, epistemic status, provenance, freshness, contradictions and confidence. A low-confidence, stale, contradicted or unrelated record is a miss, not a successful hit.
4. **Acquire on demand:** If missing/insufficient, call the configured external provider through a typed adapter. Qwen is the first provider. Do not send the whole knowledge store; send only the minimum task context needed.
5. **Validate:** Treat model output as a candidate, never as truth merely because it is fluent. Validate structure, consistency, source/evidence references where available, and task-specific tests. Keep uncertainty explicit. For high-impact or unverifiable claims, ask for another source or human review.
6. **Use now:** Make the candidate available in working memory for the current response, clearly preserving its status and provenance.
7. **Retain selectively:** Persist reusable records in the existing shared BRAIN-OS store with source provider/model/version, request/task lineage, timestamp, confidence, epistemic status, evidence references, and validation outcome. Do not store raw conversations or every generated answer as durable knowledge by default.
8. **Reuse later:** On subsequent requests, BRAIN-OS searches its own retained knowledge first. If a sufficient validated record exists, use it without calling Qwen. If it is insufficient or stale, reacquire and reconcile rather than silently overwrite.
9. **Improve:** User corrections, independent evidence and successful/failed downstream outcomes create reviewable updates. Preserve history and contradictions; never silently promote an unverified claim.

## Architecture constraints

- The BRAIN-OS cognitive core remains the owner of goals, routing, retrieval, reasoning, memory policy, validation, retention and final decisions.
- Qwen is an external, replaceable capability provider. It does not own BRAIN-OS memory, global goals or truth.
- The adapter contract must be provider-neutral so additional models can be added later without changing the core.
- Use the existing E004.1P persistence and shared knowledge classification/provenance model. No language-only store or parallel learning pipeline.
- Language, coding, planning and future domains use the same acquisition lifecycle. Domain-specific prompts/tools are adapter capabilities, not independent engines.
- Keep core operation possible when external models are disabled or unavailable. Return a clear partial/unknown result rather than fabricating knowledge.
- Keep credentials outside Git (environment variables or local secret store); never commit API keys.
- Model calls are explicit, bounded, observable and cancellable. Log provider/model, latency, token/cost metadata where available, and failure reason without logging secrets or unnecessary personal data.

## Initial Qwen integration

- Start with a Qwen provider adapter behind the BRAIN-OS capability interface.
- Keep provider base URL, model identifier, API key and timeout configurable; do not hardcode credentials or couple the core to a single endpoint.
- **Default local provider:** Ollama on the user's Windows machine, using `http://127.0.0.1:11434` and `qwen3:4b`. No API key or cloud account is required. The model is downloaded separately with `ollama pull qwen3:4b`.
- Keep the existing hosted Qwen-compatible adapter as an optional alternative, not a prerequisite. The provider interface remains replaceable.
- Candidate initial model: Qwen4. The open-weight checkpoint `Qwen/Qwen4-35B-A3B` became available on 2026-12-04. QwenCloud documents Qwen4 API support with OpenAI/Anthropic compatibility. The hosted API model identifier must be copied from the provider's current model catalogue; do not assume the Hugging Face checkpoint name is also the API model ID. Model choice remains configuration, not an architectural dependency.
- Do not fine-tune or train Qwen in this first stage. Initially use inference + BRAIN-OS retrieval/validation/retention. Later model training, adapters or alternative providers are separate evidence-based decisions.

## First implementation milestones

### Q0 — Freeze and baseline
- Pause the old dictionary/corpus-first P4.4B work.
- Preserve the existing branch and PR as historical work; do not merge it into the new path.
- Record the current main branch and existing tests before implementation.

### Q1 — Provider contract and Qwen adapters
- Implement a local Ollama adapter as the default provider and retain the hosted Qwen-compatible adapter as an optional alternative.
- Define a typed, provider-neutral request/response contract.
- Implement Qwen adapter with configuration, timeout, error mapping, redaction and deterministic mock tests.
- No direct Qwen calls from application/UI code or knowledge-store code.

### Q2 — BRAIN-OS-first retrieval
- Route requests through existing cognitive orchestration.
- Query working and persistent memory before any provider call.
- Return a hit only when relevance and epistemic-policy checks pass.
- Record an auditable cache-hit/cache-miss decision.

### Q3 — On-demand acquisition and validation
- On a miss, ask Qwen for a structured candidate with answer, claims, uncertainty and evidence/source references when available.
- Validate and classify the candidate using existing E004.2B knowledge contracts.
- Make the candidate available to the current task; keep it marked as hypothesis/unverified until the applicable validation policy passes.

### Q4 — Shared retention and reuse
- Persist accepted reusable records through E004.1P only.
- Preserve provider/model provenance, evidence, status, confidence and version history.
- Prove a second identical/related request is answered from BRAIN-OS without a second Qwen call.

### Q5 — Chat interface and capability expansion
- Add a minimal chat client only after the request lifecycle works end-to-end.
- Exercise Tamil/English conversation, translation, explanation, general knowledge and coding questions through the same core.
- Add other model providers later through the same adapter contract.

## Acceptance tests

1. **Known answer:** Seed a validated record; request it; assert BRAIN-OS returns it and Qwen call count is zero.
2. **Unknown answer:** Request absent knowledge; assert one Qwen call and a provenance-tagged candidate.
3. **Current-task use:** Assert the candidate can be used in the current response without being mislabelled as validated.
4. **Retention:** Validate a candidate; assert it is stored in the existing E004.1P store, not a new database.
5. **Reuse:** Repeat the request; assert a shared-store hit and zero additional Qwen calls.
6. **Correction:** Supply a correction; assert a versioned review/update and preservation of prior evidence.
7. **Conflict:** Add contradictory candidates; assert both are retained as conflicting hypotheses until resolved.
8. **Provider failure:** Simulate timeout/unavailable Qwen; assert graceful fallback and no fabricated answer.
9. **Provider swap:** Use a mock second provider; assert the core lifecycle is unchanged.
10. **Architecture guard:** Disable all external providers; assert existing core retrieval, memory and non-LLM tests still run.


## P4 — Shared evidence review and validation (in progress)

The first common evidence gate is implemented in `brain-os/learning/evidence-validation.mjs`.
It is domain-neutral and is wired into `createQwenBrainOsRuntime` through the
optional `evidenceValidation` configuration (or can be supplied as the existing
`validateCandidate` callback). It does not create another database,
language engine, or reasoning engine.

Promotion from hypothesis to validated requires all of the following:

1. At least one evidence item resolved for the candidate.
2. An independent verifier confirms the evidence is authentic and supports the candidate.
3. Evidence is not self-cited by the same provider/model and is not merely a system inference.
4. A deterministic/domain evaluator returns `pass`.
5. Combined confidence is at least 0.80.
6. Contradictory or unverifiable evidence blocks promotion.

The review result records rejected evidence reasons and evaluator outcome. If any
gate fails, the answer remains a hypothesis and the acquisition coordinator's
existing policy prevents trusted memory reuse. The verifier and evaluator are
explicit injected capabilities: the model cannot verify its own output simply
by asserting confidence or inventing a citation.

Initial regression coverage includes absent evidence, self-citation, unverifiable
evidence, contradiction, successful independent support, evaluator failure and
low confidence. These tests validate the policy mechanics, not the truth of
any particular Thirukkural translation. Translation-specific authoritative
reference fixtures and independent comparison are the next P4 activity.


### P4 reference benchmark: Thirukkural Kurals 1–10

A versioned pilot reference set now lives at
`thirukkural/references/kural-1-10-reference.json`. It includes the Tamil
couplets and two separately attributed English renderings: G. U. Pope's 1886
verse translation and the Drew–Lazarus prose rendering, with source URLs and
edition metadata. The Tamil text is attributed to the Central Institute of
Classical Tamil digital-library edition.

These are comparison references, not an instruction to treat one English
rendering as the only correct meaning. The dataset tests provenance and
coverage; it does not automatically certify Qwen output. Candidate translations
must be compared against the references and reviewed for meaning, key concepts,
negation, agency and imagery. An exact string match is not a suitable general
translation-quality metric.


### P4 reference-backed translation benchmark (first domain adapter)

A small benchmark adapter now uses the Project Madurai electronic edition of the
1886 G. U. Pope translation (with Drew–Lazarus commentary):
`https://www.projectmadurai.org/pm_etexts/pdf/pm0153.pdf#page=2`.
Project Madurai's header requests that its source header be retained when the
electronic file is redistributed. The repository fixture stores the source URL,
Tamil input identity and compact semantic concept criteria rather than copying
the full translation.

The first fixture set covers Kurals 1, 2, 3, 6, 7, 8 and 9. A deterministic
semantic evaluator checks whether a candidate preserves the key concepts
documented in the reference. Missing concepts, unmatched Tamil input or a
failed benchmark leave the result as a hypothesis. The adapter uses the common
P4 evidence policy and the same E004.1P retention path; it is not a separate
translation engine or knowledge store.

This is an initial benchmark, not a complete linguistic judge: concept matching
can reject obvious mismatches but cannot prove literary nuance, interpretive
correctness or translation quality for all 1,330 Kurals. Expand the reference
set and add independent Tamil-language review before claiming broad translation
accuracy.

## Explicit non-goals for this first stage

- Bulk dictionary or corpus crawling.
- Fine-tuning or training Qwen.
- Claiming BRAIN-OS independently understands language because Qwen can answer.
- Automatically trusting or promoting model-generated claims.
- Creating a separate language database, translation engine or learning engine.
- Rewriting or discarding E001–E004 foundations.

## Progress reporting

Every run must report:
- current milestone and status;
- tests run and pass/fail counts;
- whether the response came from BRAIN-OS memory or Qwen;
- whether any knowledge was retained and its epistemic status;
- Qwen call count for the test;
- next milestone and blockers.

A successful chat response alone is not proof of learning. The key evidence is: first request acquires; validation governs retention; later request reuses BRAIN-OS knowledge without another provider call.
