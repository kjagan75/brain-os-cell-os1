# EHN-3 Evidence Record

Branch: `brain-os-ehn-3-homeostasis`  
Status: experimental research; EHN-3.1 candidate rejected for the tested signal-preservation task; no candidate accepted for core use.

## Preservation

- EHN-1 remains the frozen reference and was not edited.
- EHN-3.1 implementation remains unchanged.
- EHN-3.2 adds validation only; it does not change neuron dynamics or tune EHN-3.1.
- `main` was not modified; no merge or PR approval performed.

## EHN-3.1 evidence

Integrated workflow run #458, commit `86ab4f5e7c3ab1b9aaae18f62ab99050ae4a76f1`, completed successfully. EHN-3.1 unit tests passed 5/5 and the preliminary 20-seed firing-rate sweep completed.

| Scenario | EHN-1 | LIF | EHN-3.1 |
|---|---:|---:|---:|
| low | 0.1436 | 0.1928 | 0.1322 |
| nominal | 0.3330 | 0.3330 | 0.2571 |
| high | 0.5000 | 0.5000 | 0.3430 |
| low-to-high | 0.3220 | 0.3463 | 0.2404 |
| high-to-low | 0.3207 | 0.3461 | 0.2313 |

Interpretation: adaptive threshold reduces firing in all five scenarios, including low input. Lower firing is not evidence of better signal processing. EHN-3.1 acceptance was not established by this preliminary benchmark.

## EHN-3.2 implementation and execution

Dedicated workflow: [EHN-3 Independent Validation run #1](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48950074410)  
Commit: `90913f147f80970a09596a9062ae1fb5c768aca2`  
Conclusion: success. EHN-3.1 unit tests passed 5/5; EHN-3.1 baseline experiment passed; EHN-3.2 validation completed successfully.

Protocol: 20 development seeds and 30 separate held-out seeds; same deterministic inputs across EHN-1, LIF and EHN-3.1; fixed EHN-3.1 parameters; 300 background warm-up ticks; 30 signal pulses; three-tick detection window; then 300 high-input ticks followed by 20 low-background probes. No held-out tuning.

### EHN-3.2 results

| Split | Model | Signal detection (95% CI) | False positives (95% CI) | Post-high detection | Recovery delay (probe opportunities) | Firing rate |
|---|---|---:|---:|---:|---:|---:|
| Development | EHN-1 | 0.998 [0.995, 1.000] | 0.017 [0.017, 0.018] | 1.000 | 0.000 | 0.060 |
| Development | LIF | 0.997 [0.992, 1.000] | 0.024 [0.023, 0.025] | 0.997 | 0.000 | 0.066 |
| Development | EHN-3.1 | 0.995 [0.990, 1.000] | 0.043 [0.042, 0.043] | 0.962 | 0.750 | 0.082 |
| Held-out | EHN-1 | 0.999 [0.997, 1.000] | 0.017 [0.016, 0.017] | 1.000 | 0.000 | 0.060 |
| Held-out | LIF | 0.999 [0.997, 1.000] | 0.024 [0.024, 0.025] | 1.000 | 0.000 | 0.066 |
| Held-out | EHN-3.1 | 0.997 [0.993, 1.000] | 0.042 [0.042, 0.042] | 0.952 | 0.967 | 0.082 |

Held-out descriptive resource measurements (environment-dependent): EHN-1 CPU 3.72 ms, LIF 4.26 ms, EHN-3.1 5.53 ms. Process heap deltas were -73,784, -68,056 and +97,552 bytes respectively; these are noisy process-level measurements and not stable allocation estimates.

### Interpretation and decision

- Signal detection remains high for all three models. EHN-3.1 is slightly lower than EHN-1 on held-out data (0.997 vs 0.999); the descriptive intervals overlap, so this alone is not a decisive difference.
- EHN-3.1 false-positive rate is 0.042 versus 0.017 for EHN-1 and 0.024 for LIF on held-out seeds. It therefore fails the intended noise-suppression objective.
- Following sustained high activity, EHN-3.1 detects 0.952 of probe signals versus 1.000 for both references and takes an average 0.967 probe opportunities to its first successful response.
- EHN-3.1's overall signal-task firing rate is 0.082, higher than EHN-1 (0.060), consistent with its higher false-positive rate.
- CPU time is modestly higher for EHN-3.1 in this run. Heap delta is too noisy to support a memory-cost conclusion.

**Decision: do not accept EHN-3.1 as a homeostatic improvement for this task.** It reduces firing in the earlier intensity sweep but does not suppress background false positives in the signal task and recovers less reliably after high activity. This is a negative result for the current controller and parameterisation, not proof that all adaptive-threshold approaches are ineffective.

## EHN-3.3 decision

Do not start EHN-3.3 yet. First retain this negative result and revisit the mechanism hypothesis. Any future increment must have a distinct, testable reason to address the false-positive/recovery trade-off, must be specified on development data, and must preserve a fresh held-out evaluation. No parameter tuning on the current held-out seeds.

## Limitations

This is a synthetic single-neuron experiment. The confidence intervals are normal-approximation descriptive intervals across seed-level rates, not a complete inferential analysis. The protocol does not demonstrate biological realism, learned representations, network-level information processing, generalisation, intelligence or AGI.


## EHN-3.3 homeostasis hypothesis review

Review document: [EHN-3.3 Homeostasis Hypothesis and Mathematical Design Review](EHN3-3-HYPOTHESIS-REVIEW.md).

The review concludes that the primary homeostatic target should be background activity / baseline excitability, not total firing. Useful-signal evidence should be considered separately using temporal coherence, cross-input agreement and learned relevance. Background regulation and post-stimulation sensitivity recovery should be independent processes with different time scales. Correlated noise, weak irregular signals and false-positive behaviour are explicit risks.

This is a hypothesis and design direction, not a validated model. Final equations, parameter definitions, update order, complexity analysis and ablations remain to be specified. Lightweight bounded state and simple updates are design constraints.

**Next permitted step:** EHN-3.3 mathematical model design specification and review. No EHN-3.3 implementation, EHN-1 changes, EHN-3.1/3.2 rewrites, main changes, merges or promotions are authorised by this review.


## EHN-3.3 mathematical model design v0.1

Design document: [EHN-3.3 Mathematical Model Specification](EHN3-3-MATHEMATICAL-MODEL.md).

The proposed model defines a bounded per-afferent temporal trace, a two-feature evidence gate (temporal persistence and multi-input corroboration), a slow background estimator that freezes when evidence is high, and a separate fast-release load state. The compensated non-negative excitatory input is passed into the unchanged EHN-1 membrane/adaptation/refractory recurrence with its threshold fixed. The proposed per-tick cost is O(N) time and O(N) additional state for N afferents.

This is a proposed mathematical model, not an implementation or validated result. Known risks include correlated noise passing the evidence gate, weak/irregular/single-input signals being suppressed, and the restriction to non-negative excitatory input. The document specifies ablations, adversarial tests, resource measurements and predeclared held-out acceptance gates.

**Decision:** mathematical design v0.1 is ready for technical review. No EHN-3.3 code is authorised until explicit design approval.


## EHN-3.3 design approval and initial implementation

The user approved mathematical design v0.1 and authorised the next implementation increment. An independent prototype was added:
- `src/signal-preserving-neuron.mjs`: bounded per-input traces, temporal/cross-input evidence gate, slow background estimator, separate recovery-load state, and fixed EHN-1 neuron core.
- `test/signal-preserving-neuron.test.mjs`: unit, bounds, input validation, recovery and state-restore tests.
- `src/run-ehn33-smoke.mjs`: deterministic 20-seed development-only diagnostic over independent background, correlated noise and single-channel sustained stimulation.
- `npm run experiment:ehn33`: runs the development smoke experiment.

The implementation imports EHN-1 read-only and does not alter EHN-3.1. Coefficients in the smoke runner are provisional; this is implementation verification and diagnostic development evidence only, not scientific acceptance. No held-out seeds are used. Formal acceptance margins and a calibration/freeze protocol must be specified before held-out evaluation.

The EHN-3.3 workflow now runs the existing EHN-3.1 regression, EHN-3.2 historical validation, EHN-3.3 tests and the EHN-3.3 development smoke experiment. `main` is unchanged; no merge or promotion is performed.
