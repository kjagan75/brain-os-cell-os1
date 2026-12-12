# CLM-0.1 Representation and Relationship Discovery Test

**Status:** Frozen initial protocol; implemented and run. See `CLM-REPRESENTATION-DISCOVERY-RESULTS-V0.1.md` for evidence and limitations.  
**Branch:** `brain-os-core-learning-model-v0-1`  
**Purpose:** Test whether BRAIN-OS can select a useful internal representation and discover a previously unspecified predictive relationship from experience, rather than receiving the correct feature map from the benchmark.

## 1. Claim under test

Given only raw observations, actions, and observed outcomes, can a bounded learner:

1. construct candidate internal features from raw observations;
2. identify which candidate features help predict outcomes;
3. retain the selected representation and predictive parameters;
4. restore them after process restart; and
5. use the learned relationship on held-out combinations it did not observe during training?

This tests **bounded representation and relationship discovery within a declared hypothesis grammar**. It does not test arbitrary or unconstrained invention of concepts.

## 2. Hidden environment

Each episode has two latent continuous factors:

\[
s_t = [p_t,q_t]^T, \qquad p_t,q_t\in[-1,1]
\]

The learner does not receive (p_t), (q_t), their names, or the sensor-mixing matrix. It receives only (m=8) noisy sensor values:

\[
x_t = M s_t + \epsilon_t
\]

where (M\in\mathbb{R}^{8\times2}) is a seeded, full-column-rank mixing matrix and (\epsilon_t\) is bounded zero-mean sensor noise. The matrix and latent values are environment-only.

The environment produces an observed scalar outcome:

\[
y_t = \beta_0 + \beta_p p_t + \beta_q q_t
      + \beta_a^T a_t
      + \gamma(p_t+a_{p,t})(q_t+a_{q,t}) + \xi_t
\]

where (a_t=[a_{p,t},a_{q,t}]^T), and (\xi_t) is bounded outcome noise. Coefficients and seeds are fixed before a run and hidden from the learner. A paired **null world** sets (\gamma=0\).

The environment may use this generator to score the learner, but the learner API receives only ((x_t,a_t,y_t)). No hidden state, regime label, coefficients, mixing matrix, or future outcome is exposed.

## 3. Learner hypothesis grammar

The benchmark may supply a small, generic candidate grammar, but must not supply the correct feature identity or selected feature indices.

The implemented 64-feature grammar contains:
- a constant bias;
- eight raw sensor coordinates;
- two action coordinates;
- all 36 upper-triangular sensor products (x_i x_j);
- all 16 sensor-action products (x_i a_j);
- the action-pair product (a_0 a_1).

The implementation does not standardize the raw channels. It accumulates a bounded Gram matrix and outcome cross-vector, selects features greedily by residual correlation normalised by feature energy, applies a log-sample-size residual penalty, and fits the selected readout with ridge regularisation. The feature identities and update count are persisted. This is a declared candidate grammar, not a learned grammar.

The learner must not receive:
- (p_t) or (q_t);
- the mixing matrix (M);
- the true nonzero coefficients;
- the correct sensor-pair indices;
- the value or presence of (\gamma);
- labels such as "interaction", "factor 1", or "factor 2".

**Important interpretation:** the generic pairwise-product grammar is an inductive bias supplied by the designer. A positive result establishes feature selection and relationship learning inside that grammar, not unrestricted autonomous representation invention.

## 4. Data protocol

Use 20 independent environment seeds, with a fixed protocol per seed.

1. **Warm-up / baseline:** no-op and isolated-action transitions. The two action channels are not simultaneously active. This identifies main effects but does not expose joint action combinations.
2. **Discovery stream:** expose a predeclared small number of joint-action outcomes (for example 40). Each prediction must be recorded before its outcome is revealed. The learner may update its feature selection and predictor only after observing that outcome.
3. **Restart:** persist selected feature identities, normalization statistics, predictor parameters, update counts, and evidence boundary. Close and reopen the process. Predictions on a fixed probe set must match exactly (or within a documented floating-point tolerance).
4. **Held-out transfer:** evaluate on new state values and joint-action combinations never used for updates. No held-out outcome may be fed back into learning.
5. **Null-world control:** repeat the protocol with \(\gamma=0\) to measure spurious interaction selection.

Use distinct seeded streams for training, calibration, and held-out evaluation. Freeze all thresholds, feature budgets, and acceptance criteria before held-out evaluation.

## 5. Required comparisons

- **Linear baseline:** raw standardized sensor and action features only; no pairwise feature expansion.
- **Adaptive candidate learner:** generic pairwise candidate grammar plus online feature selection and predictor updates.
- **Random-feature control:** same feature budget, but candidate features selected without outcome-informed selection.
- **Shuffled-outcome control:** break the action/outcome association while preserving marginal data distributions.
- **Action-blind control:** remove action information.
- **Oracle upper bound (evaluation only):** use environment-known latent variables and true interaction form. Never expose it to the learner.

Keep the existing fixed polynomial scalar agent and existing supplied-pair residual learner as historical baselines; do not relabel them as representation discovery.

## 6. Measurements

Report per seed and aggregate 95% confidence intervals for:

- prequential MAE and held-out MAE;
- paired held-out improvement over linear, random-feature, shuffled-outcome, and action-blind controls;
- selected feature count and feature-family selection rates;
- nonlinear feature selection and held-out degradation in the null world;
- restart prediction equality and continuation without replay;
- active parameter count and raw observation rows retained.

The initial benchmark did not yet capture SQLite file bytes, peak heap, or CPU/update time. Those are required additions for the next protocol version.

Do not report training fit as evidence of generalisation.

## 7. Predeclared acceptance criteria

A run is eligible for a positive conclusion only if all of the following hold. The v0.1 run is a partial result because its false-feature-selection tolerance was not numerically pre-registered, and the explicit action-pair feature was not recovered:

1. The adaptive learner improves held-out MAE by at least 20% over linear, with a paired 95% CI excluding zero.
2. It beats random-feature, shuffled-outcome, and action-blind controls.
3. The selected feature budget stays within 16 and no raw training rows are retained.
4. The null-world nonlinear-feature false-selection rate stays within a numerically pre-registered tolerance, and held-out error degrades by no more than 5% relative to the null linear baseline.
5. Restart restores the same predictions and learning continues without replay.
6. All criteria hold across seeds; failures and per-seed variation remain visible.

**Protocol v0.1 gap:** criterion 4 did not specify a numerical false-selection tolerance before the run. The measured null nonlinear-feature selection rate was 10% (2/20 seeds), so this part of criterion 4 is unscored rather than passed.

If the learner fails, preserve the failure. Do not expand the feature grammar or tune thresholds against held-out data. Any revised hypothesis requires a new protocol version and fresh seeds.

## 8. Scientific interpretation boundaries

A positive result supports this narrow statement:

> BRAIN-OS selected useful features from raw mixed observations and learned a predictive interaction within a predeclared bounded feature grammar, then transferred it to held-out combinations.

It does **not** establish:
- arbitrary self-invented representations;
- semantic understanding;
- open-world causal discovery;
- language understanding;
- robust continual learning;
- AGI.

If the adaptive learner does not beat the controls, the correct conclusion is that this candidate discovery mechanism is not yet demonstrated.

## 9. Implementation boundary

This document defines the first falsifiable experiment only. It does not authorise changes to EHN, the frozen EHN-1 baseline, the V0.3 cognitive engine, E004 stores, or the task engine. The experiment should first run as an isolated world-model increment on this branch, reusing the existing predictor and SQLite test harness where practical. Integration is considered only after the experiment passes and the relevant adapter contracts are reviewed.

No changes to `main`, no merge, no PR promotion, and no held-out tuning are permitted by this protocol. The initial implementation is isolated on the specified branch; the measured result is partial and does not authorise integration.
