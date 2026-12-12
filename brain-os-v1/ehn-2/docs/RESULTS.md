# EHN-2 Evidence Tracker

Status: **EHN-2 experimental validation gates completed on the current research branch.** The balanced-neutral STDP rule is retained as an optional EHN-2 candidate only. EHN-1 remains the frozen reference and has not been modified.

Latest integrated evidence: [Core and Experiment Validation run #455](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902766772), successful on 2026-12-12. Its EHN-2 test, sensitivity, STDP discrimination, candidate comparison, held-out distribution, association, resource, A→B→A retention and candidate network end-to-end steps all succeeded. The same run also exercised the separate EHN-1 tests and other repository experiments; it is not an EHN-2-only run.

## Evidence ledger

| ID | Deliverable | Status | Evidence |
|---|---|---|---|
| EHN2-0 | Inspect EHN-1 source, specification, tests and experiment results | Complete | `MATHEMATICAL-REVIEW.md` |
| EHN2-1 | Document equations, assumptions, gaps and candidate hypotheses | Complete | `MATHEMATICAL-REVIEW.md` |
| EHN2-2 | Add exact mathematical regression tests against frozen EHN-1 | Passed | 10 mathematical contract tests; [run #290](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48895779565); subsequently included in [run #455](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902766772) |
| EHN2-3 | Add CI path and validation step | Passed | Integrated workflow; [run #455](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902766772) |
| EHN2-4a | Deterministic one-factor sweep (30 cases × 2,400 steps) and resource probes (10/100/500 pairs) | Passed | `src/sensitivity-sweep.mjs`, `test/sensitivity-sweep.test.mjs` |
| EHN2-4b | Execute sweep, inspect measured operating envelope and publish results | Passed | [Sensitivity results](SENSITIVITY-RESULTS.md); [run #305](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48897390547) |
| EHN2-4c | Correct signed membrane-potential bound and report labels | Passed | [run #320](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48898078174) |
| EHN2-5a | Matched correlated/anti-correlated/independent STDP experiment (20 seeds; delays 1/2/4/8/16) | Passed | [run #333](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48898322577) |
| EHN2-5b | Assess baseline saturation versus timing discrimination | Completed; weakness recorded | Independent 5% streams drifted to mean final weight 1.8913; [STDP results](STDP-DISCRIMINATION-RESULTS.md) |
| EHN2-6a | Compare balanced STDP rates and neutral coincident-event handling | Passed | [run #353](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899015836) |
| EHN2-6b | Execute matched candidate comparison | Passed | 660 matched candidate runs; independent-stream mean final weight 0.1831 versus baseline 1.8913; [candidate results](STDP-CANDIDATE-RESULTS.md) |
| EHN2-6c | Confirm candidate on second held-out event distribution (1/5/10/20% independent rates) | Passed | 400 matched runs; candidate reduced independent drift at all tested rates and retained correlated > anti-correlated ordering; [held-out results](STDP-HELDOUT-RESULTS.md), [run #372](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48899661335) |
| EHN2-6d | Validate useful-versus-irrelevant input discrimination | Passed | 60 matched runs; candidate mean margin 1.8373 versus baseline 0.8397; 20/20 positive-margin seeds; [association results](ASSOCIATION-DISCRIMINATION-RESULTS.md), [run #384](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48900065148) |
| EHN2-6e | Extract reusable balanced-neutral candidate rule and test its mathematical contract | Passed | `src/candidates/balanced-neutral-stdp.mjs`, `test/balanced-neutral-stdp.test.mjs`; included in [run #455](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902766772) |
| EHN2-6f | Candidate SQLite persistence and update-loop resource probe | Passed, with limitations | Exact candidate-synapse SQLite restoration; 10/100/500-synapse probe; about 47% slower at 500 synapses in that hosted run; no reliable heap measurement. [Resource results](CANDIDATE-PERSISTENCE-RESOURCE-RESULTS.md), [run #421](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48901134999) |
| EHN2-6g | A→B→A sequential association retention | Passed for this controlled task | 60 matched runs; candidate retained about 90% of A while learning B; positive-margin rate 20/20 in all phases. Minimum candidate margin during B was only 0.0083. [Retention results](ASSOCIATION-RETENTION-RESULTS.md), [run #436](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48901789194) |
| EHN2-6h | Candidate network end-to-end integration, frozen inference and SQLite network restoration | Passed | EHN-1 neurons/event loop with EHN-2 candidate synapse; relevant-input response 100%, distractor response 0% in the reported 20-seed task; restoration and incompatible-rule snapshot rejection tested. [Run #453](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902749674) |
| EHN2-6i | Re-run all EHN-2 gates in integrated repository workflow | Passed | Every EHN-2 workflow step succeeded in [run #455](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48902766772) |

## Candidate measurements worth retaining

| Experiment | Frozen EHN-1 baseline | Balanced-neutral candidate |
|---|---:|---:|
| Independent 5% stream mean final weight | 1.8913 | 0.1831 |
| Relevant/distractor mean margin | 0.8397 | 1.8373 |
| A retention after B acquisition | Baseline task margin 0.0433 in A-return | A retention fraction 0.8998 |
| Network task distractor response | Baseline responds to both inputs | 0% in tested candidate task |

These are results from different controlled protocols; do not compare rows as if they were one common benchmark.

## Decision and limitations

1. **EHN-1 remains frozen.** No EHN-1 source, tests, package, documentation or historical result is changed by EHN-2.
2. **Balanced-neutral STDP is an optional EHN-2 experimental rule, not a replacement for EHN-1 STDP.** Do not silently use it as the default.
3. The candidate passed the tested mathematical, synthetic event-distribution, relevant/distractor, retention, persistence and small network end-to-end gates.
4. The candidate resource probe showed a relative slowdown at 500 synapses; no reliable heap/memory conclusion is available.
5. The A→B→A result is a two-association synthetic retention result, not general continual learning. The minimum margin during B was 0.0083.
6. The network result is a small synthetic task, not broad generalisation, biological realism, semantic understanding or AGI.
7. These experiments do not establish that the EHN-2 candidate improves the separate hidden-world prediction benchmark. That benchmark's negative EHN-1 result remains preserved independently.
8. EHN-2's experimental evidence closure does **not** mean PR #117 is merged or that EHN-2 is promoted into `main`.

## Preservation check

- EHN-1 engine is imported as the frozen reference; no EHN-1 files are changed.
- EHN-2 candidate code, tests, SQLite store and evidence are isolated under `brain-os-v1/ehn-2/`.
- No new neuron type is approved by EHN-2.
- The balanced-neutral rule remains optional and explicitly identified by its rule/snapshot identity.
- All work remains on the research branch; do not merge PR #117 or modify `main` as part of this evidence update.

## Next research stage

EHN-2 is sufficiently evidenced to stop expanding its experiment list for now. Begin EHN-3.1 independently as a homeostatic adaptive-threshold experiment. Compare against frozen EHN-1 and a simple leaky integrate-and-fire baseline. Keep the candidate in a new EHN-3 directory and branch; do not edit EHN-1, EHN-2 implementation, or `main`.
