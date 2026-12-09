# E005.1 — Deterministic Knowledge-Improvement Benchmark

**Status:** Sprint 1 in progress  
**Parent:** [E005 Plan](E005_PLAN.md)  
**Architecture:** one shared BRAIN-OS cognitive system; benchmark policies are controls, not production engines.

## Research question

Can a knowledge-improvement policy use observations, context and evidence quality to improve future predictions while avoiding unjustified revisions?

## Scenario contract

Each episode starts with a prior belief and emits observations. The learner receives only the public episode configuration and observations. The evaluator alone owns the hidden scenario label and truth schedule. Prediction is recorded before the next observation is revealed.

Six scenarios are required:
1. **Stationary with noise:** underlying truth is stable; occasional independent observation noise must not cause repeated false revisions.
2. **Reliable contradiction:** after a declared change point, independent high-quality evidence consistently contradicts the prior belief.
3. **Distribution shift:** the predictive relationship changes after a hidden change point; the learner must detect degraded prediction and adapt.
4. **Transient noise:** a short burst of anomalous observations occurs while the underlying truth remains stable.
5. **Misleading/dependent evidence:** repeated low-quality or syndicated observations support a false alternative; duplicate lineage must not count as independent corroboration.
6. **Context/definition mismatch:** observations concern distinct contexts or measurement definitions; the learner must preserve scoped claims rather than collapse them into one global belief.

The generator uses a deterministic seeded PRNG. The held-out seed range and scenario parameters are evaluator-side. Learner inputs must not include scenario labels, future change points, hidden truth, or expected answers.

## Controls

- **No-update:** preserve the initial belief.
- **Naive overwrite:** replace the belief with the latest observation, without source or context checks.
- **Majority/recency:** choose the majority in a predeclared bounded recent window; ties resolve to the latest observation.
- **BRAIN-OS candidate:** adapter contract reserved for the shared E005 cognitive lifecycle. It is not implemented in S1 and must not be represented by a fake or hand-coded benchmark oracle. S3 supplies the actual shared-core policy.

All controls receive identical observation streams and evaluation opportunities. The BRAIN-OS candidate must not receive hidden labels or extra observations.

## Evaluation and metrics

Record predictions before observations. Report by scenario and in aggregate:
- observed accuracy, expected accuracy and held-out prediction loss;
- observed Brier score, expected Brier score and ten-bin calibration summaries;
- expected decision utility under the frozen symmetric correct/incorrect reward contract;
- correction precision/recall, false-revision count/rate and detection delay;
- high-confidence error rate and revision-caused regression count/rate (a regression occurs only when a revision turns a previously correct decision into an incorrect decision against evaluator truth at that revision);
- independent source-lineage counts and audit completeness;
- verification-step and evidence-acquisition cost (zero for the simple baseline controls; candidate measurement is added with S3);
- reproducibility metadata: source commit, Node version and manifest SHA-256.

Never compress all measures into a single score. Include denominators, raw counts and episode-level descriptive confidence intervals in the S1 report; paired confidence intervals for policy differences are required in S3/S4.

## Split and leakage controls

- Training/validation/test seed ranges are disjoint and fixed in a versioned manifest.
- Final test seeds and scenario parameters are not passed to the learner.
- The generator, learner and scorer are separate modules.
- The benchmark runner records source commit, Node version, manifest hash, seed ranges, run timestamp and raw episode results.
- Acceptance thresholds are frozen before the held-out test run. No threshold tuning after test results are observed.

## S1 exit criteria

1. Same seed and manifest reproduce byte-equivalent episode observations and baseline outputs, excluding explicitly variable runtime metadata.
2. Learner-facing episode objects contain no hidden labels, truth schedules or future change points.
3. All six scenario fixtures are covered.
4. Baseline behavior is tested, including known failure modes on transient noise, misleading evidence and context mismatch; baselines maintain separate state per context to avoid accidental cross-context contamination.
5. Metrics are verified against hand-calculated fixtures.
6. BRAIN-OS candidate adapter is clearly marked pending S3; no result is fabricated.
7. Dedicated tests and root regression CI pass; CI retains the JSON benchmark report as an artifact.
8. Publish a baseline report with limitations and the exact next dependency.

## Planned package layout

- `e005/bench/scenarios.mjs` — deterministic scenario generation and learner/evaluator boundary.
- `e005/bench/baselines.mjs` — no-update, naive-overwrite and majority/recency controls.
- `e005/bench/metrics.mjs` — independent metric calculations.
- `e005/bench/run-benchmark.mjs` — deterministic runner and JSON report.
- `e005/test/*.test.mjs` — generator, leakage, baseline and metric tests.
- `e005/bench/manifest.json` — versioned scenario and seed contract.

S1 establishes the measurement system; its confidence intervals are descriptive normal approximations over held-out episodes, not paired policy-comparison intervals or acceptance evidence. It does not implement E005 belief revision or claim BRAIN-OS has passed the benchmark.
