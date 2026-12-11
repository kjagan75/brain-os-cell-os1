# EHN-2 Evidence Tracker

Status: initial review, 10 mathematical contract tests, 30-case sensitivity sweep and full combined workflow passed in run #305; signed-potential bound correction is in the next CI validation.

| ID | Deliverable | Status | Evidence |
|---|---|---|---|
| EHN2-0 | Inspect EHN-1 source, specification, tests and experiment results | Complete | Mathematical review |
| EHN2-1 | Document equations, assumptions, gaps and candidate hypotheses | Complete | MATHEMATICAL-REVIEW.md |
| EHN2-2 | Add exact mathematical regression tests against frozen EHN-1 | Passed (10 tests) | [CI run #290](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48895779565), EHN-2 step success |
| EHN2-3 | Add CI path and validation step | Passed; full combined workflow success | [CI run #290](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48895779565) |
| EHN2-4a | Add deterministic one-factor sweep (30 cases × 2,400 steps) and resource probes (10/100/500 pairs) | Passed in CI run #305 | `src/sensitivity-sweep.mjs`, `test/sensitivity-sweep.test.mjs` |
| EHN2-4b | Execute sweep, inspect measured operating envelope and publish results | Passed; measurements and limits recorded | [Sensitivity results](SENSITIVITY-RESULTS.md), [CI run #305](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48897390547) |
| EHN2-4c | Correct signed membrane-potential bound and report labels | Implemented; awaiting latest CI | `src/sensitivity-sweep.mjs`, `test/sensitivity-sweep.test.mjs` |
| EHN2-5a | Implement matched correlated/anti-correlated/independent STDP experiment (20 seeds; delays 1/2/4/8/16) | Implemented; awaiting CI | `src/stdp-discrimination.mjs`, `test/stdp-discrimination.test.mjs` |
| EHN2-5b | Execute experiment and assess saturation versus timing discrimination | Awaiting CI | `npm run stdp:discrimination` |
| EHN2-6 | Implement one justified EHN-2-only mechanism and matched comparison | Blocked on EHN2-5b evidence | Phase 4 |

## Preservation check

- EHN-1 engine is imported by tests, not edited.
- EHN-1 tests, package, docs and demo are not modified by EHN-2.
- EHN-2 has its own directory, package and validation tests.
- No new neuron type is introduced in this increment.

## Interpretation boundary

Passing the mathematical-contract tests verifies the tested equations and invariants under specified cases. It does not prove biological realism, universal stability, superior learning, generalisation or AGI.
