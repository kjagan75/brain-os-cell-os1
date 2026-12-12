# CLM v0.1.1 — Frozen Validation Protocol

**Status:** Protocol specification; freeze before implementation and confirmatory execution.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Baseline:** CLM v0.1 code, protocol and results remain immutable comparison evidence.  
**Purpose:** Resolve the v0.1 feature-budget saturation and null-selection gaps, measure feature-family evidence and resource use, and test adaptation to a changed sensor mapping without using confirmatory held-out outcomes for tuning.

## 1. Questions and claims

The confirmatory run asks whether the v0.1 learner can:

1. retain predictive transfer on unseen state/action combinations;
2. use calibration data to select a smaller representation without sacrificing material predictive accuracy;
3. avoid selecting nonlinear features in a null world at an acceptable observed rate;
4. expose which candidate feature families it selects;
5. adapt to a changed sensor mapping and quantify retention on the original mapping; and
6. do so within measured CPU, heap and SQLite storage costs.

A positive result supports only bounded feature selection and adaptation inside the existing 64-feature grammar. It does not establish arbitrary representation invention, semantic learning, causal understanding or AGI.

## 2. Frozen implementation boundary

The learner receives only eight sensor values, two action values and an observed scalar outcome. It must not receive latent factors, sensor-mixing matrices, generator coefficients, hidden labels or future outcomes.

The existing candidate grammar and maximum of 16 selected features remain unchanged for this protocol:
- indices 0–10: bias, raw sensors and raw actions;
- indices 11–46: sensor-pair products;
- indices 47–62: sensor-action products;
- index 63: action-pair product.

The existing v0.1 branch and result files are preserved. No changes to EHN, V0.3 cognitive engine, E004 stores, task engine or `main`.

## 3. Data separation and seeds

Use 20 fresh confirmatory seeds: **1001–1020**. Do not reuse the v0.1 seeds.

For each seed, use independent deterministic random streams for:
- training;
- calibration;
- confirmatory held-out evaluation;
- null-world training/calibration/held-out evaluation;
- changed-mapping adaptation and retention.

The same hidden sensor mapping is used within each ordinary train/calibration/held-out condition. The changed-mapping condition uses a separately generated full-column-rank mapping.

### Ordinary interaction world

- 700 isolated/no-op warm-up transitions.
- 40 joint-action discovery transitions.
- 300 calibration transitions, generated independently.
- 500 confirmatory held-out joint-action transitions.
- No held-out outcome may update the learner, tune a threshold, select a feature, or choose a model.

### Null world

Use the same protocol and data counts with the interaction coefficient set to zero. Null-world calibration is separate from null-world held-out evaluation.

### Changed sensor mapping

1. Train and calibrate under mapping A using the ordinary training/calibration budget.
2. Freeze the selected model and score a predeclared mapping-A retention probe.
3. Switch to mapping B without revealing either mapping to the learner.
4. Allow a fixed adaptation budget of 40 joint-action outcomes under B, with prequential predictions recorded before each outcome.
5. Score a fresh mapping-B held-out stream without updates.
6. Re-score the original mapping-A probe after adaptation to measure forgetting/retention.

This is an adaptation test, not zero-shot invariance. Mapping-B held-out data must remain untouched until all choices are frozen.

## 4. Complexity selection — calibration only

Test the following fixed penalty multipliers against the v0.1 residual-selection threshold:

`{1, 2, 4, 8, 16}`

For each multiplier:
1. fit a candidate on training data only;
2. evaluate on the distinct calibration stream;
3. record calibration MAE and selected feature count.

Choose the **smallest representation** whose calibration MAE is within one standard error of the lowest calibration MAE. The standard error is computed across per-row absolute calibration errors for the minimum-MAE candidate. If no simpler candidate qualifies, choose the minimum-MAE candidate.

After choosing the multiplier, refit one final model on training plus calibration data using that fixed multiplier. Do not inspect held-out results until this model and all thresholds are frozen.

The multiplier grid, one-standard-error rule and feature cap are fixed in this document. Do not expand the grid or alter the rule after seeing confirmatory held-out results.

## 5. Pre-registered acceptance criteria

These are operational gates for this 20-seed experiment, not claims about population-wide probabilities.

### Predictive transfer
- Adaptive model improves mean held-out MAE over the linear baseline by at least 20%.
- Paired 95% confidence interval for absolute MAE improvement has a lower bound above zero.
- Adaptive model beats the matched random-feature and shuffled-outcome controls by paired 95% confidence intervals whose lower bounds are above zero.

### Complexity
- Median selected feature count is at most 12.
- No run exceeds the hard cap of 16.
- Report the full per-seed count distribution and calibration-selected penalty multipliers.
- If the accuracy gate fails, a smaller model alone is not a pass.

### Null-world false selection
- At most 1 of 20 null-world seeds may select any nonlinear feature (indices 11–63).
- Also report the exact binomial/Wilson interval; the operational gate must not be described as proof that the underlying false-selection probability is 5% or less.
- Null-world held-out MAE degradation versus the linear baseline must have a paired 95% confidence-interval upper bound no greater than 5%.

### Feature-family evidence
Report, separately:
- sensor-pair selection rate and count;
- sensor-action selection rate and count;
- direct action-pair selection rate;
- per-family held-out ablation effect, where ablation removes that family and refits the remaining selected coefficients on training plus calibration sufficient statistics only.

Do not require direct selection of feature 63 as a pass condition: sensor mixing can distribute the latent interaction across correlated sensor-pair and sensor-action candidates. A direct action-pair selection failure must nevertheless remain visible and must not be described as recovery of the complete planted equation.

### Persistence and resource accounting
- Restart must restore predictions exactly within the existing documented floating-point tolerance and permit another update.
- Report peak heap delta, elapsed CPU/process time for training and refit, and SQLite file bytes.
- Report the measurement method and runtime versions. Resource measurements are descriptive for this runner and are not directly generalisable to every home machine.

### Changed mapping and retention
Report mapping-B held-out MAE before adaptation where meaningful, after the fixed adaptation budget, and mapping-A retention MAE after adaptation. Compare against a linear baseline and a fresh-from-scratch mapping-B learner with the same adaptation budget. No single result may be labelled robust continual learning without repeated evidence and a predeclared retention threshold.

## 6. Controls and reporting

Retain the linear, random-feature, shuffled-outcome and action-blind controls where applicable. Add:
- calibration-selected adaptive model;
- fixed-penalty variants for diagnostic calibration reporting;
- fresh mapping-B learner;
- mapping-A retention probe.

Use paired seed-level comparisons and report means, standard deviations, 95% confidence intervals, per-seed outcomes and all failed gates. Report prequential error separately from final held-out error.

## 7. Execution and change control

1. Freeze this protocol before changing learner code.
2. Implement calibration-only complexity selection and measurement instrumentation on this branch.
3. Add deterministic tests for penalty selection, data-boundary enforcement, restart and resource report fields.
4. Run unit/regression tests first.
5. Run the 20 fresh confirmatory seeds once the implementation and protocol checks pass.
6. Preserve the v0.1 benchmark artifact and results unchanged.
7. Update the agile plan with exact evidence and failed gates.
8. Do not integrate, merge, open a promotion PR, or alter `main` without separate explicit approval.

## 8. Interpretation

Technical tests passing means the experiment executes correctly. Scientific acceptance requires the pre-registered gates above. A failed gate is a useful result and must be recorded without post-hoc threshold changes. Any later change requires a new protocol version and fresh seeds.
