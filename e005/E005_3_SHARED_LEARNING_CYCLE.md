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
- Compare 2–8 explicitly supplied alternative hypotheses using verified, independent, context-matched evidence; return a ranked result or an ambiguous outcome without mutating the current belief.
- Select a discriminating verification check by expected information gain per unit cost, then execute it through a caller-supplied deterministic adapter. Verified, unavailable and failed outcomes are recorded in the shared journal; execution alone never revises a belief.
- Append a new immutable knowledge version through the existing E005 revision repository after the evidence gate is met.
- Keep an auditable append-only prediction/observation/verification journal in the existing E004.1P SQLite file. Restore outstanding predictions, lineage checks, rolling evidence windows and the audit trace when the learning-cycle adapter is reconstructed.

## Explicit limitations

- This increment uses a conservative deterministic rolling evidence threshold and prior-weighted estimate, not a learned causal model or calibrated Bayesian posterior.
- It does not autonomously discover new context keys. A context mismatch remains unresolved until a separately registered scoped belief exists.
- Verification execution is an adapter boundary, not a built-in web or external-source client. The caller supplies the executor; this increment does not yet connect live web acquisition or automatically turn verification results into observations.
- Prediction, observation, hypothesis-comparison, verification-selection and verification-execution traces are append-only in the shared SQLite file. The cycle restores outstanding predictions, lineage checks and rolling evidence windows from this journal after reconstruction.
- A benchmark adapter now invokes this actual shared lifecycle through the existing E004.1P SQLite store and E005.2 revision repository. Its development runner uses training and validation seeds only; held-out candidate evaluation and pre-registered acceptance thresholds remain E005.4 work.
- The original development parameters used five independent observations and four agreeing contradictions. A sensitivity trial is now running with four observations and three agreeing contradictions, retaining prior weight 1 and minimum source quality 0.8. This trial is not accepted unless the full validation report shows faster genuine-change detection without unacceptable false revisions or context regressions. None of these parameters may be treated as held-out acceptance thresholds.
- No live web acquisition, LLM self-validation, Thirukkural, coding application or A1.3/A1.4/A1.5 integration.

## Validation

Dedicated tests cover explicit bootstrap, prediction-before-observation, challenge/revision/reaffirmation, rolling independent-lineage gating, context isolation, prior-weighted immutable version creation, stale prediction handling, expected-information-gain verification selection, journal immutability, SQLite close/reopen persistence and learning-cycle reconstruction. Candidate-adapter tests exercise the real shared SQLite lifecycle. BRAIN-OS CI #532 passed with 20 E005 tests and retained both the E005.1 baseline and E005.3 development reports; it does not run candidate evaluation on held-out seeds.

## Training and validation development evidence (not acceptance)

The first integrated candidate run covered 240 episodes (six scenarios × 20 training seeds and 20 validation seeds) and all three controls. The candidate received only public observations and context; evaluator truth and scenario labels were kept outside the learner. Held-out candidate seeds were not executed.

On validation, combining reliable-contradiction and distribution-shift episodes, paired candidate-minus-control differences were:

| Comparison | Expected Brier difference (95% CI) | Expected utility difference (95% CI) |
|---|---:|---:|
| BRAIN-OS vs no-update | -0.1794 [-0.2032, -0.1556] | +0.4358 [+0.3572, +0.5145] |
| BRAIN-OS vs naive overwrite | -0.0834 [-0.0998, -0.0670] | +0.0892 [+0.0699, +0.1084] |
| BRAIN-OS vs majority/recency | +0.0175 [+0.0125, +0.0225] | -0.0039 [-0.0130, +0.0052] |

Negative Brier differences favour BRAIN-OS; positive utility differences favour BRAIN-OS. The current candidate improves on no-update and naive overwrite in the combined conditions, but it does not beat majority/recency on Brier score. Its stationary and transient-noise false-revision rates were zero in this validation sample. These are development results on synthetic data, not held-out acceptance evidence or proof of general intelligence.
