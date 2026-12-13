# Sprint 1.1.9 — C.6 Implementation and Validation Report

## Scope implemented

C.6 is implemented as an independent active-learning track. C.5 files, thresholds, training seeds, held-out seeds and benchmark outputs are unchanged.

- **C.6.1 Open-set novelty:** nearest-neighbour support envelope calibrated from known training examples; returns known, uncertain, novel or abstain. Threshold is frozen before held-out evaluation.
- **C.6.2 Active exploration:** Bayesian hypothesis weights, predictive entropy, expected information gain and deterministic seeded random selection. Policies share two interventions per task.
- **C.6.3 Causal experiment design:** chooses matched control/treatment pairs by expected information gain per cost; rejects unmatched context; records negative and positive results with episode provenance; supports snapshot/restore/freeze.
- **C.6.4 Held-out transfer:** 80 disjoint task seeds compare active, random and uncertainty-only policies on anonymous candidate experiment IDs. Two observations are used to identify a hidden four-way causal program; the benchmark reports the resulting posterior confidence.
- **C.6.5 Resource profile:** wall time, process CPU time, RSS, heap, peak RSS, serialized model bytes and evidence bytes are emitted by the CPU-only benchmark.
- **C.6.6 Audit:** independent script recomputes partition, budget, policy and resource invariants.

## Reproduction

From `brain-os-v1/integrated-mvp`:

```bash
npm run test:phase-c6
npm run benchmark:phase-c6
npm run audit:phase-c6 -- /path/to/phase-c6-report.json
```

The CI workflow runs the test suite, benchmark, audit and retains machine-readable evidence for 90 days.

## Interpretation boundary

This experiment uses synthetic low-dimensional numeric sensors and a finite, supplied hypothesis space. The learner autonomously selects interventions within that space; it does not invent arbitrary hypotheses, infer semantic categories from raw perception, or demonstrate unrestricted open-world causal discovery. The uncertainty-only baseline is predictive-entropy maximisation and is deliberately tested against an uninformative noisy action. Results must be interpreted only within this benchmark distribution. Runner resource measurements are not a substitute for profiling on the user's home computer. No AGI claim is made.

## Acceptance rule

CI must pass all C.6 contract tests, the held-out benchmark and all independent audit checks. If the measured active policy does not beat both baselines, C.6 is not considered successful even if code tests pass.


## Validation revisions

The first CI attempt exposed and corrected two issues before acceptance: information gain now uses predictive entropy minus expected conditional outcome entropy, and matched-intervention posterior updates now evaluate the control/treatment outcome pair against each hypothesis. The final acceptance result is the exact-head CI run and its retained benchmark artifact.
