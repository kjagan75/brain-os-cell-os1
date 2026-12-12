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


## EHN-3.3 implementation smoke result — workflow run #17

Workflow: [EHN-3 Independent Validation run #17](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48957508204). Commit: `9ddb3e1d248fc7159ad49f433966c56123be7985`. Result: success.

- Existing EHN-3.1 regression and EHN-3.2 historical validation steps completed.
- EHN-3.3 unit tests: 7/7 passed.
- Full package tests: 12/12 passed (5 EHN-3.1 tests plus 7 EHN-3.3 tests).
- EHN-3.3 development smoke runner completed on 20 development seeds; no EHN-3.3 held-out data was used.

Development smoke diagnostics (mean spikes over 1,200 ticks):

| Scenario | EHN-1 | EHN-3.3 | EHN-3.3 background spikes | EHN-3.3 exact signal-tick spikes |
|---|---:|---:|---:|---:|
| Independent background with repeated four-input pulses | 50.85 | 30.00 | 0.00 | 30.00 |
| Correlated common-mode noise | 130.75 | 71.55 | 71.55 | 0.00 |
| Sustained single-channel high input | 103.60 | 1.00 | 1.00 | 0.00 |

Interpretation:
- The independent-background smoke case is encouraging but is only a simple diagnostic; exact signal-tick counts are not a validated recall measure.
- Correlated common-mode noise still produces candidate spikes. This confirms the known limitation that multi-input temporal evidence can misclassify correlated noise as supported activity.
- Sustained single-channel input is strongly suppressed under the provisional parameters. With four equal weights, the approved weighted temporal evidence (T=\sum_i w_i z_i) is at most 0.25 for a single active afferent. With the smoke coefficients `betaT=0.4` and `tauG=0.3`, the evidence gate cannot cross the freeze threshold from that channel alone. This is a concrete single-input signal-preservation failure mode, not a passing result.

The smoke run is not formal scientific validation. Coefficients remain provisional. Do not tune against held-out data. The next task is a focused EHN-3.3 evidence-model revision review: resolve single-afferent evidence scaling and correlated-noise discrimination, then update the mathematical specification before further parameter calibration. No held-out validation, merge or promotion is authorised by this smoke result.


## EHN-3.3.1 separate evidence pathways — implementation verification

The user approved the EHN-3.3.1 mathematical revision and authorised an isolated development implementation. The original EHN-3.3 v0.1 implementation remains unchanged.

Added:
- `src/separate-evidence-neuron.mjs`: single-channel, multi-channel and temporal positive evidence pathways; separate common-mode diagnostic; bounded OR-style evidence integration; unchanged v0.1 background/recovery equations; unchanged EHN-1 response core.
- `test/separate-evidence-neuron.test.mjs`: seven focused tests.
- `npm run test:ehn331` and an additional CI step in the EHN-3 validation workflow.

Dedicated workflow run #26: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48961345067 — completed successfully. The workflow passed the EHN-3.1 regression tests, EHN-3.1 baseline experiment, EHN-3.2 historical validation, EHN-3.3 v0.1 tests and development smoke experiment, and the new EHN-3.3.1 pathway tests.

An initial run #24 exposed one test assertion that expected a multi-channel residual mean above 0.5. The specified formula divides residual activity by N-1, including inactive channels; the assertion was corrected to reflect that equation. The subsequent complete workflow run #26 passed. No model equation or implementation was changed to make that test pass.

**Interpretation:** implementation and regression checks pass. No development scenario benchmark or scientific acceptance claim has yet been made for EHN-3.3.1. Common-mode analysis is diagnostic only and is not yet demonstrated to separate meaningful coordinated signals from correlated noise. Parameters remain provisional. Do not access held-out data or tune against historical held-out seeds. Next: run a development-only matched scenario comparison against EHN-1 and EHN-3.3 v0.1, then freeze parameters and numerical acceptance margins before requesting any fresh held-out evaluation.

Preservation: EHN-1, EHN-3.1, EHN-3.2 and EHN-3.3 v0.1 remain unchanged; `main` was not modified; no merge or promotion was performed.


## EHN-3.3.2 matched development comparison — execution pending

Added `src/run-ehn332-comparison.mjs`, `npm run experiment:ehn332`, and protocol `docs/EHN3-3-2-DEVELOPMENT-COMPARISON.md`. The workflow now runs this comparison after EHN-3.3.1 pathway tests.

The runner compares frozen EHN-1, preserved EHN-3.3 v0.1 and EHN-3.3.1 using identical per-seed input frames across four development scenarios: single-channel pulses versus sustained single-channel noise; coordinated pulses versus common-mode noise; ordered repeated patterns versus irregular bursts; and weak probes after sustained stimulation. It reports event recall, negative-tick false-positive rate, detection latency, firing rate, elapsed CPU time, descriptive heap delta and EHN-3.3.1 pathway score distributions.

**Status:** code and workflow changes are committed; the first CI execution is pending. No benchmark result is claimed yet. This is development-only, with no held-out data or parameter tuning. The benchmark labels are synthetic task labels, not semantic understanding. No merge, promotion or change to EHN-1 was made.


## EHN-3.3.2 matched development comparison — workflow run #36

Workflow: [EHN-3 Independent Validation run #36](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48962013630)  
Commit: `ff296b638fe65ff33f6f24aca36eeb458dd28c06`  
Result: **success**. All workflow steps completed, including the EHN-3.3.2 comparison. The package test step passed 19/19 tests.

Protocol: 20 matched development seeds, 1,200 ticks per scenario, identical per-seed input frames across EHN-1, EHN-3.3 v0.1 and EHN-3.3.1. No held-out data, parameter search or tuning. Metrics below are means across the 20 development seeds.

| Scenario | Model | Event recall | False-positive tick rate | Mean latency (ticks) | Firing rate | CPU ms/run |
|---|---|---:|---:|---:|---:|---:|
| Single-channel | EHN-1 | 1.000 | 0.027 | 1.00 | 0.035 | 0.206 |
| Single-channel | EHN-3.3 v0.1 | 0.000 | 0.000 | — | 0.000 | 1.163 |
| Single-channel | EHN-3.3.1 | 1.000 | 0.026 | 2.00 | 0.034 | 2.107 |
| Coordinated vs common-mode | EHN-1 | 1.000 | 0.063 | 0.00 | 0.075 | 0.128 |
| Coordinated vs common-mode | EHN-3.3 v0.1 | 1.000 | 0.009 | 0.00 | 0.022 | 0.656 |
| Coordinated vs common-mode | EHN-3.3.1 | 1.000 | 0.062 | 0.00 | 0.074 | 0.237 |
| Repeated pattern vs noise | EHN-1 | 1.000 | 0.008 | 1.00 | 0.022 | 0.038 |
| Repeated pattern vs noise | EHN-3.3 v0.1 | 0.000 | 0.000 | — | 0.000 | 0.330 |
| Repeated pattern vs noise | EHN-3.3.1 | 1.000 | 0.000 | 2.00 | 0.014 | 0.241 |
| Post-stimulation recovery | EHN-1 | 1.000 | 0.000 | 0.00 | 0.138 | 0.051 |
| Post-stimulation recovery | EHN-3.3 v0.1 | 1.000 | 0.000 | 1.00 | 0.138 | 0.507 |
| Post-stimulation recovery | EHN-3.3.1 | 1.000 | 0.000 | 1.00 | 0.138 | 0.233 |

EHN-3.3.1 mean pathway diagnostics (single / multi / temporal / common-mode / combined gate):
- Single-channel: 0.245 / 0.010 / 0.043 / 0.791 / 0.276
- Coordinated vs common-mode: 0.224 / 0.077 / 0.061 / 0.901 / 0.264
- Repeated pattern vs noise: 0.114 / 0.011 / 0.143 / 0.841 / 0.208
- Post-stimulation recovery: 0.297 / 0.234 / 0.067 / 0.910 / 0.348

### Interpretation

1. **Single-channel preservation improved relative to EHN-3.3 v0.1.** EHN-3.3.1 recovered all labelled events, whereas v0.1 detected none. Its false-positive rate (0.026) was essentially the same as EHN-1 (0.027), not a demonstrated improvement over the reference. Mean event latency was one tick slower than EHN-1.
2. **Common-mode discrimination remains unresolved.** EHN-3.3.1 had 0.062 false-positive tick rate, nearly identical to EHN-1 at 0.063. Its common-mode diagnostic was high (0.901), but the diagnostic is intentionally not connected to the gate. This confirms that measuring common-mode structure alone does not suppress it.
3. **Repeated-pattern result is promising but narrow.** EHN-3.3.1 achieved 1.000 event recall and 0.000 false-positive rate in this synthetic scenario, compared with EHN-1's 0.008 false-positive rate. It also had a two-tick mean event latency versus one tick for EHN-1. The scenario is limited and does not establish general pattern/noise discrimination.
4. **Recovery probe recall was 1.000 for all three models.** EHN-3.3.1 and v0.1 had one-tick mean latency; EHN-1 responded at zero-tick mean latency. This scenario provides no recall advantage for EHN-3.3.1.
5. **Resource results are not conclusive.** The per-run CPU measurements are extremely small and vary with execution/JIT effects; they are descriptive only. Heap deltas are noisy process-level values and cannot establish allocation cost. A warmed-up repeated benchmark is needed before making efficiency claims.

### Decision

**Do not accept EHN-3.3.1 as a general improvement or promote it.** It repairs the specific single-channel and repeated-pattern detection failures observed in v0.1, but does not reduce common-mode false positives relative to EHN-1 and adds detection latency in two scenarios. No variant dominates across all scenarios.

The next research increment should be a mathematical review of whether common-mode structure can be distinguished from meaningful coordinated activity using additional context (for example, learned temporal expectation or prediction error), rather than treating common-mode magnitude itself as a noise label. This requires a new explicit model review before implementation. Keep the current three variants frozen as comparison references. No held-out evaluation, tuning, merge or promotion is authorised by these development results.

Limitations: synthetic hand-labelled tasks; 20 development seeds; seed-level standard deviations were zero for the displayed recall and false-positive rates in this run. These outcomes are not evidence of semantic understanding, biological realism, generalisation or AGI.
