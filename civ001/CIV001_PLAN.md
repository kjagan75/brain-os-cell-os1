# CIV-001 — Integrated Cognitive Validation

## Purpose

Run one reproducible integration experiment across the approved BRAIN-OS foundations, with traceable prerequisite evidence from E001 through E004. CIV-001 is a cross-milestone validation workstream; it does not replace or renumber the canonical E004.3 Evidence and Provenance milestone.

## What this experiment actually integrates

1. **E001-E003:** consume the recorded successful experiment evidence manifest. These stages remain independent synthetic learning experiments; CIV-001 does not pretend their different algorithms are one shared runtime.
2. **E004.1:** persist a structured knowledge snapshot and verify exact recovery after closing and reopening the store.
3. **E004.1P:** retain the SQLite persistence validation as a prerequisite gate; this first integration path uses the E004.1 store API.
4. **E004.1G:** retain the graph adapter and controlled benchmark validation as a prerequisite gate. The integration scenario exercises semantic relations in the classification registry, not a live Neo4j/SQLite graph adapter.
5. **E004.2A:** activate an explicit attention-routing network from a goal through a hypothesis and observation to a validated knowledge item.
6. **E004.2B:** classify knowledge, retain confidence/provenance/evidence, retrieve typed relationships and reject unvalidated claims from grounded output.

## Scenario

A bounded engineering knowledge task asks the system to identify evidence-backed ways to reduce request latency. The fixture contains:
- a goal;
- a hypothesis about cold starts;
- a measured observation;
- a validated rule supported by explicit experiment references;
- typed semantic relations, including a proposed relation and a validated support relation.

The activation network is deliberately specified separately from semantic relations. CIV-001 does not convert every semantic relation into a neuron synapse.

## Acceptance criteria

- The prerequisite manifest includes E001, E002, E003.1-E003.5, E004.1, E004.1P, E004.1G, E004.2A and E004.2B evidence references.
- The E004.1 store accepts the structured snapshot, survives close/reopen, and returns a snapshot that reconstructs to the same classification counts and relationships.
- Knowledge classification preserves kind, epistemic status, confidence, provenance and evidence references independently.
- The activation engine propagates deterministically through bounded synchronous waves.
- Grounded retrieval returns only items that are validated, evidence-backed, above the confidence threshold and sufficiently activated.
- Hypotheses and unsupported claims are not promoted to validated output.
- All integration tests and the existing root regression suite pass on Node.js 20+.
- The report states scope limitations and does not claim AGI.

## Non-goals and honest boundaries

- No rerun or merger of E001-E003 algorithms into one learning engine.
- No live AWS calls, Lambda deployment, ECS deployment or employer source code.
- No autonomous natural-language classification.
- No live graph database transaction in this first CIV-001 test.
- No LLM dependency.
- No claim of open-ended reasoning, general intelligence, consciousness or AGI.

## Readiness decision

A passing CIV-001 result demonstrates a bounded integration path across persistent storage, explicit knowledge classification, semantic relationships, deterministic activation and evidence-gated retrieval, with prior learning stages traceable to their CI evidence. It does not establish that the cognitive system can independently understand or solve arbitrary real-world tasks.

The next step after acceptance is a separate real-world application experiment using a purpose-built Node.js/TypeScript Lambda-style insurance-booking service, followed by a behavior-preserving ECS/Fargate migration assessment.


## Current validation result (2026-12-07)

CIV-001 integration tests and the complete root regression suite passed. The retained report shows four knowledge records and two semantic relations restored after restart, four deterministic activation waves ending in quiescence, and only the validated evidence-backed rule returned.

E004.1G is closed: workflow #47812196616 passed adapter/transaction tests, fair backend comparison, abstraction-summary and dependency-aware cache validation. Its five summary-cache trials reported zero stale reads and matching SQLite/Neo4j summaries before and after mutation. Evidence artifact: 16056412105.

**Historical readiness correction (2026-12-18):** E004.2B PR #6 was merged to `main` on 2026-12-07 as merge commit `43163e7dbaf71cc89c953a4a5bd0563b31e0628a`; exact-head CI run #47825769590 passed. The former review-pending statement is obsolete as a current PR status. Important audit finding: the existing CIV-001 source/test still encode the original review-pending snapshot (`ci-passed-review-pending`) and assert a `review-pending` report value. Preserve that field as historical evidence for the original run; the manifest adds `currentStatus: merged-and-ci-passed`. Before rerunning CIV-001, update its status contract and tests in a separately reviewed code change. This does not close E004.3–E004.5 or establish general intelligence. The prerequisite manifest is a traceability index, not an independent remote-artifact verifier.
