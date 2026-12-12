# CLM v0.1.1 — Confirmatory Validation Results

**Protocol:** [CLM v0.1.1 frozen validation protocol](CLM-REPRESENTATION-DISCOVERY-PROTOCOL-V0.1.1.md)  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Confirmatory seeds:** 1001–1020 (20 independent seeds)  
**Workflow:** [BRAIN-OS CI run #48972223096](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48972223096)  
**CLM validation job:** success; unit/persistence tests, original v0.1 benchmark, v0.1.1 benchmark and both artifact uploads completed.

## 1. Main results

| Measure | Result |
|---|---:|
| Adaptive held-out MAE | **0.12816** (95% CI 0.11903–0.13729) |
| Linear held-out MAE | 0.31750 (95% CI 0.30997–0.32504) |
| Relative MAE improvement | **59.6%** (95% CI 56.8%–62.4%) |
| Mean selected feature count | **16.0 / 16** |
| Nonlinear selection in null world | **0 / 20** |
| Null false-selection Wilson 95% interval | 0%–16.1% |
| Null-world relative MAE degradation | 0% |
| Mean train/selection elapsed time | 25.49 ms |
| Mean measured heap delta | +3.05 MB (highly variable; 95% CI -0.41 to +6.52 MB) |
| SQLite model file | 86,016 bytes |
| Raw observation rows retained | 0 |

Predictive transfer is strong and clears the pre-registered 20% improvement gate. The adaptive learner also beat the matched random-feature control in this run; the full paired comparisons and per-seed records are retained in the workflow logs/artifact.

## 2. Acceptance gates

| Gate | Outcome | Interpretation |
|---|---|---|
| At least 20% improvement over linear with paired CI above zero | **Pass** | 59.6% mean relative improvement |
| Median feature count at most 12 | **Fail** | Every seed still selected 16 features |
| Hard cap of 16 | Pass | No run exceeded the cap |
| Null nonlinear selection in at most 1/20 seeds | Pass | 0/20 observed; Wilson upper bound is still 16.1%, so this does not prove a population rate below 5% |
| Null-world MAE degradation upper CI at most 5% | Pass | No nonlinear features selected; same null MAE as linear |
| No raw observation rows retained | Pass | Sufficient statistics only |

**Overall scientific status: partial; not accepted for integration.** The complexity-control hypothesis failed. A higher calibration penalty was not enough to reduce the selected representation under the frozen rule.

## 3. Feature-family evidence

| Family | Mean selected count | Selection rate | Mean held-out ablation MAE increase |
|---|---:|---:|---:|
| Sensor-pair | 1.90 | 100% | +0.12271 |
| Sensor-action | 2.65 | 100% | +0.14247 |
| Action-pair | 0.45 | 45% | +0.02838 |

The learner frequently uses sensor-pair and sensor-action features. Direct action-pair feature 63 was selected in 45% of seeds, compared with 0/20 in v0.1. Its lower selection rate and ablation effect mean complete recovery of the planted interaction equation is still not established.

## 4. Changed sensor mapping

Under a new hidden sensor-mixing matrix:
- mean MAE before adaptation: 0.76656;
- mean MAE after 40 online adaptation outcomes: 0.29963;
- mean MAE on the original mapping after adaptation: 0.13058.

This is evidence that the learner can adapt after a mapping shift while retaining much of its previous mapping-A performance in this particular synthetic test. It is not zero-shot invariance, and 40 adaptation examples are part of the tested protocol.

## 5. Resource interpretation

On the GitHub-hosted runner, the measured training/selection interval averaged about 25.5 ms and the persisted SQLite file averaged 86 KB. Heap delta averaged about 3.05 MB but varied substantially and can be affected by garbage collection. These are runner-specific observations, not a guarantee of identical resource use on a home machine.

## 6. Technical validation and limitations

- World-model unit and persistence test suite passed.
- Original v0.1 benchmark completed and its artifact was retained.
- Frozen v0.1.1 benchmark completed and its artifact was retained.
- SQLite model persistence remains backward-compatible with v0.1 JSON state.
- The CI workflow now uses `pipefail`, so a benchmark process error cannot be hidden by `tee`.

This run supports predictive transfer, null-world rejection in the observed sample, and adaptation to one changed sensor mapping. It does **not** solve feature-budget saturation, establish a low population false-selection probability, demonstrate arbitrary representation invention, or justify integration with V0.3/E004/task engine.

## 7. Decision and next research increment

Do not integrate CLM into the production cognitive engine yet. The next mathematical review should focus narrowly on why the one-standard-error calibration rule leaves all 16 features selected. Candidate research directions include correlated-feature grouping, an explicit complexity term in the calibration objective, or stability selection across resampled calibration partitions. Any changed selector requires a new protocol version and fresh seeds; do not tune against these v0.1.1 confirmatory held-out outcomes.
