# BRAIN-OS E0 — Evolutionary Intelligence Foundation

An independent-from-scratch Python research prototype. This project lives in its own directory and branch; it does not import, call, or reuse existing BRAIN-OS/NLCI implementation code.

## Current implemented scope
- Bounded internal state and transparent intrinsic-drive scoring.
- Autonomous discovery of missing concepts from a synthetic environment's concept inventory.
- Goal generation without the caller supplying a goal list.
- Learning facts from environment feedback and retaining their evidence source/confidence.
- Append-only experience, fact, and prediction-trial records in SQLite.
- Durable internal state, learned knowledge, and prediction evidence across process restarts.
- A bounded autonomous cycle that stops when its known inventory is learned or its step budget is exhausted.
- Pre-action success forecasts for the current synthetic fact-lookup task, updated from prior observed outcomes using a Beta(1,1) prior.
- Task-conditioned metacognitive status with Brier score, aggregate calibration gap, posterior mean, and Wilson interval.
- Chronological, leakage-safe held-out comparison of task-conditioned Beta estimates, pooled Beta and shrinkage baselines.
- Controlled synthetic task-family benchmarks and task-selection stress experiments across fixed seeds and nominal/shifted regimes.
- An auditable two-edge relational-composition primitive in `e0_foundation.reasoning`.
- A separate SQLite relational store in `e0_foundation.relational_memory` for asserted facts and derived proof records, with unique evidence IDs, persisted premise provenance and versioned inference rules.
- An initial E3 developmental-learning slice: explicit observation classification, durable episode memory, and repeated category co-occurrence statistics in SQLite.
- Ordered E3 temporal episodes with a first-order next-event transition model, held-out scoring, and abstention when transition evidence is tied or absent.
- E3 recurring symbolic sequence-pattern mining with episode-level support and held-out precision/recall/F1 evaluation.
- A guarded E3 controlled cause/effect baseline: paired effect estimation accepts randomized matched pairs and rejects observational data as causal evidence.
- A versioned, context-aware SQLite world model that stores only observed facts with provenance and preserves context-free contradictions as ambiguity.

The developmental-learning slice currently operates on explicitly supplied synthetic observations and explicit feature-to-category rules. Its associations are episode-level co-occurrences, not causal discoveries. It is not yet a sensor-perception system or a general learner. The relational store is not yet connected to the live autonomous agent. Derived facts are stored separately and never used as asserted premises. Contradictory assertions are retained rather than silently resolved. The live autonomous fact-learning loop remains limited to one synthetic fact-lookup task family. This is a closed-world research prototype, not open-ended curiosity, general reasoning, or an AGI claim.

## Requirements
- Python 3.12+
- No third-party runtime dependencies in the initial kernel
- SQLite (Python standard library)
- pytest for development tests

## Run
```bash
python -m pip install -e ".[dev]"
python -m e0_foundation --db e0_memory.sqlite3 --steps 10
pytest
```

The same database can be reused across runs. The demo does not require an LLM, network access, credentials, or a training dataset.

## Evidence policy
A feature is considered implemented only when:
- its behaviour is specified;
- tests cover normal and failure cases;
- the full suite passes;
- the demo emits inspectable evidence;
- claims remain within what the tests demonstrate.

## Safety boundary
The prototype may propose learning goals and candidate strategy changes. It cannot alter its protected objective, execute arbitrary shell commands, access external accounts, spend money, or deploy self-modifying code. Candidate changes require tests and explicit promotion gates.

## Experimental task-selection work
The CLI contains controlled synthetic curriculum experiments comparing random, round-robin and adaptive candidates under stipulated learning curves, noisy feedback and distribution shifts. These are diagnostic experiments only. No strategy is promoted; the synthetic results do not demonstrate semantic transfer to unseen tasks.

## Relational reasoning primitive (experimental)
Given `A --r--> B` and `B --r--> C`, the caller-specified rule can derive `A --r2--> C`. The two premise evidence identifiers are retained. Confidence is the minimum premise confidence, a bottleneck heuristic rather than a calibrated probability. See `docs/RELATIONAL_REASONING_PRIMITIVE_2026-12-17.md`.

## SQLite relational memory (experimental)
`RelationalMemory` stores asserted facts separately from derived facts. Each asserted fact has a unique evidence ID. Each derived proof stores both premise IDs, confidence and rule version (`two_edge_relation_composition/v1`). Derivation is performed transactionally from asserted facts only; repeated runs are idempotent. Conflicting assertions remain visible. The module has focused tests for restart persistence, provenance, duplicate IDs, contradictions, cycles, confidence thresholds and the boundary preventing inferred facts from becoming premises.

The CLI now reports a held-out graph evaluation comparing direct asserted-fact recall with the supplied two-hop rule over seeded, unseen entity labels, disconnected edges and wrong-relation noise. It is a structural sanity check, not a test of learned rules or semantic understanding; see `docs/RELATIONAL_EVALUATION_2026-12-17.md`. The relational store is not yet integrated with the autonomous agent, and no open-world or natural-language reasoning claim is made.


## E3.6 predictive learning
The E3.6 slice adds pre-outcome context/horizon-conditioned Beta-Bernoulli forecasts, explicit outcome matching, signed/squared prediction errors, post-outcome updates, Brier/log-loss/calibration diagnostics, chronological prequential held-out evaluation and durable SQLite evidence. It is a binary-outcome baseline only; see docs/E3.6_PREDICTIVE_LEARNING.md. The CLI emits a small deterministic predictive-learning example using unique trial IDs per run.


## Explicit cross-family grammar alignment (experimental)
`e0_foundation.e3_8_alignment.ExplicitGrammarAlignment` supports transfer across different symbolic task vocabularies only when a caller supplies grammar-scoped exact mappings for roles, entity types, actions, relations and values. Unmapped symbols remain isolated; the adapter never guesses semantic equivalence. See `docs/E3.8.9_EXPLICIT_GRAMMAR_ALIGNMENT.md`. This is a trusted-mapping adapter, not ontology induction.
