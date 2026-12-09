# E005.3 — Shared cognitive learning cycle

**Status:** Implementation in progress on `e005-3-shared-cognitive-learning-cycle`.
**Parent:** [E005 plan](../../e005/E005_PLAN.md).
**Architecture:** one shared BRAIN-OS cognitive lifecycle. This adapter coordinates E004 classification and E004.1P revision persistence; it does not own another knowledge store, activation graph, or application-specific engine.

## Scope

- Explicitly bootstrap a stable belief key from an existing E004 classified record.
- Record a prediction against the current revision head before an observation is supplied.
- Associate observations with context, source, lineage, integrity, quality and evidence references.
- Challenge on an initial verified contradiction; evaluate a rolling window of five independent, verified, high-quality observations and revise only when at least four contradict the current belief. Use a prior-weighted probability update rather than replacing the belief with one observation.
- Keep low-quality, unverified, dependent and context-mismatched evidence unresolved. Reaffirm a challenged belief when a later independent window supports the current belief.
- Append a new immutable knowledge version through the existing E005 revision repository after the evidence gate is met.
- Keep an auditable episode trace. Prediction/observation traces are in-memory in this increment; durable revision lineage remains in the shared SQLite store.

## Explicit limitations

- This increment uses a conservative deterministic rolling evidence threshold and prior-weighted estimate, not a learned causal model or calibrated Bayesian posterior.
- It does not autonomously discover new context keys. A context mismatch remains unresolved until a separately registered scoped belief exists.
- It does not yet implement active verification selection or a durable prediction/observation journal.
- A benchmark adapter now invokes this actual shared lifecycle through the existing E004.1P SQLite store and E005.2 revision repository. Its development runner uses training and validation seeds only; held-out candidate evaluation and pre-registered acceptance thresholds remain E005.4 work.
- No live web acquisition, LLM self-validation, Thirukkural, coding application or A1.3/A1.4/A1.5 integration.

## Validation

Dedicated tests cover explicit bootstrap, prediction-before-observation, challenge/revision/reaffirmation, rolling independent-lineage gating, context isolation, prior-weighted immutable version creation and stale prediction handling. Candidate-adapter tests exercise the real shared SQLite lifecycle. BRAIN-OS CI runs the training/validation development benchmark and retains its report as an artifact; it does not run candidate evaluation on held-out seeds.
