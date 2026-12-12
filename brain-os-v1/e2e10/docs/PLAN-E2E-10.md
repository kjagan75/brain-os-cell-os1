# E2E-10 — Agile Plan

Branch: `brain-os-e2e-10-hidden-variables`
Base: `brain-os-e2e-9-autonomous-discovery`
Status: design baseline created; implementation and validation pending.

## Increment 1 — Freeze experiment contract
- [x] Define hidden-confounder, direct-effect and hidden-mediator worlds.
- [x] Define identifiability boundary and required abstention.
- [x] Define comparators, data-split safeguards and proposed gates.
- [ ] Review/freeze executable configuration before final benchmark.

## Increment 2 — Minimal end-to-end learner
- [ ] Generate seeded episodes with noisy and missing X/Y observations.
- [ ] Implement observation-only baseline.
- [ ] Implement intervention-aware learner with uncertainty and abstention.
- [ ] Keep hidden variables and oracle isolated to simulator/evaluator.
- [ ] Persist model/evidence in SQLite and test restart equivalence.

## Increment 3 — Validation
- [ ] Unit tests for missing data, interventions, confounding, abstention and leakage.
- [ ] Pilot run; retain failures and revise only with documented rationale.
- [ ] Freeze gates/config, then run paired-seed held-out benchmark.
- [ ] Publish results, confusion matrices, calibration, confidence intervals and limitations.

## Exit criteria
A complete reproducible command/workflow runs simulation -> learning -> held-out evaluation -> SQLite restart check -> machine-readable and Markdown results. No claim of success until exact-head CI and artifacts are inspected.

## Guardrails
- E2E-9 remains unchanged.
- No main-branch merge without explicit user approval.
- Do not use held-out data for learning or threshold tuning.
- Do not claim direct X->Y when only a total causal effect is identifiable.
- Preserve all negative results.
