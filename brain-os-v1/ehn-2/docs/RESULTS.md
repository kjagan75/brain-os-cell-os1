# EHN-2 Evidence Tracker

Status: initial review, 10 mathematical contract tests, 30-case sensitivity sweep and full combined workflow passed in run #305; signed-potential correction passed in run #320; STDP discrimination passed in run #333.

| ID | Deliverable | Status | Evidence |
|---|---|---|---|
| EHN2-0 | Inspect EHN-1 source, specification, tests and experiment results | Complete | Mathematical review |
| EHN2-1 | Document equations, assumptions, gaps and candidate hypotheses | Complete | MATHEMATICAL-REVIEW.md |
| EHN2-2 | Add exact mathematical regression tests against frozen EHN-1 | Passed (10 tests) | [CI run #290](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48895779565), EHN-2 step success |
| EHN2-3 | Add CI path and validation step | Passed; full combined workflow success | [CI run #290](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48895779565) |
| EHN2-4a | Add deterministic one-factor sweep (30 cases × 2,400 steps) and resource probes (10/100/500 pairs) | Passed in CI run #305 | `src/sensitivity-sweep.mjs`, `test/sensitivity-sweep.test.mjs` |
| EHN2-4b | Execute sweep, inspect measured operating envelope and publish results | Passed; measurements and limits recorded | [Sensitivity results](SENSITIVITY-RESULTS.md), [CI run #305](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48897390547) |
| EHN2-4c | Correct signed membrane-potential bound and report labels | Passed; full combined workflow | [CI run #320](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48898078174) |
| EHN2-5a | Implement matched correlated/anti-correlated/independent STDP experiment (20 seeds; delays 1/2/4/8/16) | Passed; full combined workflow | [CI run #333](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48898322577) |
| EHN2-5b | Execute experiment and assess saturation versus timing discrimination | Completed; independent streams drifted near upper bound (mean final weight 1.8913); findings recorded | [STDP results](STDP-DISCRIMINATION-RESULTS.md) |
| EHN2-6a | Compare balanced STDP rates and neutral coincident-event handling against baseline | Passed; full combined workflow | [CI run #353](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899015836) |
| EHN2-6b | Execute 660 matched candidate runs and assess independent drift versus timing discrimination | Completed; balanced-neutral mean independent final weight 0.1831 vs baseline 1.8913; timing order preserved | [Candidate results](STDP-CANDIDATE-RESULTS.md) |
| EHN2-6c | Confirm candidate on a second held-out event distribution (1/5/10/20% independent rates) | Implemented; awaiting CI | `src/stdp-heldout-validation.mjs`, `test/stdp-heldout-validation.test.mjs` |
| EHN2-6d | Execute 400 matched held-out runs and inspect results | Passed; candidate reduced independent drift at all four rates and preserved timing order | [Held-out results](STDP-HELDOUT-RESULTS.md), [CI run #372](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899661335) |
| EHN2-6e | Validate on a task requiring useful-versus-irrelevant input discrimination | Implemented; EHN-2 test and execution step passed in run #384 | `src/association-discrimination.mjs`, `test/association-discrimination.test.mjs` |
| EHN2-6f | Execute 60 matched task runs and assess relevant/distractor separation | Passed; candidate margin 1.8373 vs baseline 0.8397; 20/20 positive-margin seeds | [Task results](ASSOCIATION-DISCRIMINATION-RESULTS.md), [CI run #384](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48900065148) |
| EHN2-6g | Extract reusable EHN-2 candidate synapse rule and test its mathematical contract | Implemented; awaiting CI | `src/candidates/balanced-neutral-stdp.mjs`, `test/balanced-neutral-stdp.test.mjs` |
| EHN2-6h | Validate candidate persistence, resource use and further-task transfer | Blocked on EHN2-6g CI | Phase 4h |

## Preservation check

- EHN-1 engine is imported by tests, not edited.
- EHN-1 tests, package, docs and demo are not modified by EHN-2.
- EHN-2 has its own directory, package and validation tests.
- No new neuron type is introduced in this increment.

## Interpretation boundary

Passing the mathematical-contract tests verifies the tested equations and invariants under specified cases. It does not prove biological realism, universal stability, superior learning, generalisation or AGI.
