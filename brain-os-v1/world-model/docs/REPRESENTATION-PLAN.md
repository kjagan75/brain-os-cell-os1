# Representation Discovery — Agile Plan

## Current decision (2026-12-11)
- Latest validated increments: nonlinear interaction learning (20 seeds; CI #236) and the local end-to-end Node.js learning agent with SQLite restart persistence (CI #268).
- The local agent learns from 240 state/action/outcome observations, uses its model to choose 12 goal-directed actions, and reduced goal distance from 0.65 to 0.00391. SQLite restored 252 model updates and 252 experience records after restart.
- No LLM/Qwen or pretrained model participates in learning, prediction or action selection.
- Preserve the additive and nonlinear learners as validated compact baselines. The next increment is a slightly richer multi-variable environment, retaining the complete observe→learn→remember→predict→act→evaluate→persist loop.
- Governance: work remains on `brain-os-world-model-generalisation`; PR #117 remains draft/open; `main` is unchanged and no merge is authorised.


## Status
- [x] Define raw sensory world with hidden low-dimensional dynamics and mixed noisy channels.
- [x] Ensure learners see only sensory observations, actions and next observations.
- [x] Implement batch PCA, random-projection control and raw-sensor baseline.
- [x] Add tests and 20-seed batch benchmark with confidence intervals.
- [x] Confirm batch PCA infers 3 components in all 20 seeds and preserves prediction with 65% fewer readout parameters.
- [x] Implement single-pass incremental covariance PCA using online mean/covariance sufficient statistics; no observation dataset is retained.
- [x] Validate incremental learner dimension discovery, reconstruction and end-to-end prediction in the integrated 20-seed CI run.
- [ ] Validate the new 20-seed sensor-remapping + dynamics-shift adaptation benchmark in integrated CI.
- [ ] Test transfer to a second task and measure retention/forgetting.

## Existing conclusion
Batch PCA discovered three components from 16 noisy sensor channels, retained 98.737% of training variance, reconstructed held-out inputs about 89 times better than a matched-dimension random projection, and matched raw-input predictive accuracy with 112 rather than 320 readout parameters. It remains a conventional baseline, not a novel BRAIN-OS algorithm.

## Current increment
Incremental covariance PCA now updates its mean and covariance sufficient statistics one observation at a time. It retains only fixed-size statistics, not the observation dataset, and receives no hidden state, mixing matrix, action, next-state label or held-out data during representation learning. A small eigensolver derives the basis after the stream ends. Once frozen, a linear readout is fitted from the training transitions. The integrated workflow runs this benchmark beside batch PCA, raw input and matched random projection.

## Validated incremental result
The 20-seed streaming-covariance PCA benchmark passed in CI (run 48873618769). It selected 3 components in all 20 seeds, retained 98.7373% variance and matched batch PCA/raw-input prediction, with 112 versus 320 readout parameters. See RESULTS-INCREMENTAL-REPRESENTATION.md. The basis is materialized at stream end; per-observation basis updates and adaptation under sensor remapping remain untested.

## Current shift experiment (validation pending)
A second seeded world changes both the 16×3 sensor mixing matrix and latent transition equations. The experiment evaluates the frozen regime-A model on regime B, then refits streaming covariance PCA and a readout from B prefixes of 50, 100, 200 and 400 observations. It measures held-out B adaptation and held-out A retention. This is a checkpoint re-fit baseline, not a persistent online learner: each checkpoint builds a fresh representation/readout. Protocol: SHIFT-ADAPTATION-TEST.md. Results are pending CI.

## Next
After this shift benchmark passes, implement a single persistent learner that updates without resetting, then test second-task transfer and retention. Preserve all prior EHN negative findings. Keep PR draft and unmerged; do not modify main.


## Persistent adaptation increment (validated)
A persistent learner is initialized once from regime A. It then processes regime-B transitions in order, updating its running sensory mean, a fixed-rank Oja subspace, and its multi-output normalized-LMS readout once per transition. The same representation and readout objects survive all checkpoints; there is no batch refit, replay, reset, or retained observation dataset. The benchmark compares frozen A, the existing checkpoint-refit baseline, and persistent adaptation at 50/100/200/400 observations, measuring held-out B accuracy and held-out A retention. This is an online-learning baseline, not evidence of AGI or autonomous concept formation. See PERSISTENT-ADAPTATION-TEST.md and RESULTS-PERSISTENT-ADAPTATION.md.

## Validated persistent adaptation result
Integrated CI run 48876570588 passed all steps. Across 20 seeds, persistent online Oja + normalized-LMS adaptation improved regime-B MAE from 0.06048 frozen to 0.03244 after 400 observations, but checkpoint refitting reached 0.00525. Persistent learning retained more regime-A performance (A MAE 0.04103) than refitting (0.05788), though both forgot relative to the original 0.00516. This demonstrates a stability–plasticity trade-off, not a win: the persistent learner is too slow on the new regime. Preserve this baseline and result. Next test should improve adaptation speed while protecting old knowledge, with identical held-out restrictions. Full results: RESULTS-PERSISTENT-ADAPTATION.md.


## Dual-timescale experiment (validated)
The new candidate keeps the regime-A PCA/readout immutable as a slow pathway and adds a fast Oja subspace plus normalized-LMS residual head. A novelty gate, calibrated only from regime-A training sensor reconstruction residuals, controls fast correction at inference. The learner updates once per incoming B observation and retains no rows. It is compared with frozen, checkpoint-refit and persistent Oja baselines at 50/100/200/400 observations. This design specifically tests whether a stable old pathway plus a fast plastic residual can improve the stability–plasticity trade-off. Limitation: the novelty gate is sensor-distribution based and may not detect dynamics-only shifts. Protocol: DUAL-TIMESCALE-TEST.md. Results: RESULTS-DUAL-TIMESCALE.md.


## Validated dual-timescale result
CI run 48877322564 passed. Across 20 seeds, at 400 B observations the dual-timescale learner achieved B MAE 0.02995 versus 0.00525 for checkpoint refit and 0.03244 for persistent Oja. Its A MAE remained 0.00533, close to the original 0.00516; persistent Oja degraded to 0.04103 and refitting to 0.05788. The gate activated on average 0.00377 for held-out A and 0.91083 for held-out B. Conclusion: excellent retention under the tested sensor remapping, but new-regime learning remains far from refit accuracy. Gate success may depend on sensor-distribution novelty; test dynamics-only shifts next. Full results in RESULTS-DUAL-TIMESCALE.md.


## Dynamics-only adaptation experiment (validated)
The new benchmark holds the sensor mixing matrix fixed (mapping seed 101) and changes only the latent transition equations. It compares frozen A, checkpoint refit, persistent Oja and dual-timescale learners over 20 seeds, with 50/100/200/400 observation checkpoints. The dual novelty threshold is calibrated only on A training observations. It reports gate activation on both regimes as well as old/new held-out MAE. This directly tests whether the previous novelty gate detects a dynamics change without sensor remapping. Protocol: DYNAMICS-ONLY-TEST.md. Results: RESULTS-DYNAMICS-ONLY.md.


## Validated dynamics-only result
CI run 48877940720 passed. With a fixed sensor mapping and changed latent transition equations, the novelty gate did not activate on B (mean 0.00072) compared with A (0.00377). Dual B MAE remained at 0.02435, effectively frozen-model performance, while dual A retention stayed near original (0.00521). Persistent Oja adapted to B (0.01361 at 400) but A MAE degraded to 0.01660. Checkpoint refit reached B 0.00525 but A degraded to 0.02273. Conclusion: sensor reconstruction novelty cannot detect dynamics-only change. Next experiment: detect persistent prediction error online, use it to open the fast pathway, and compare false activation on A against adaptation on B. Keep slow A pathway immutable and retain no history.


## Prediction-error-driven dual-timescale experiment (implementation added; validation pending)
A new candidate keeps the slow regime-A PCA/readout immutable and adds a fast Oja/residual-LMS pathway. Instead of sensor reconstruction novelty, an exponentially smoothed normalized one-step prediction error opens the fast pathway. The threshold is calibrated on a separate regime-A stream and does not update weights. Each online transition is predicted before its target is observed; only after observation may the error monitor and fast pathway update. The benchmark includes dynamics-only B adaptation, held-out old/new regime evaluation, and B→A switch-back. It compares frozen, checkpoint refit, persistent Oja, sensor-novelty dual and prediction-error dual. No replay or retained observation rows. Protocol: PREDICTION-ERROR-DUAL-TEST.md. Results: RESULTS-PREDICTION-ERROR-DUAL.md. Integrated CI validation is pending.


## Prediction-error-driven dual-timescale result (initial 20-seed run passed)
Initial integrated CI run 48879473892 passed all workflow steps. Under a dynamics-only shift with familiar sensors, the prediction-error detector improved held-out B MAE from 0.02436 frozen to 0.01706 after 400 observations. This outperformed sensor novelty (0.02435) but remained behind persistent Oja (0.01361) and checkpoint refit (0.00525). A retention degraded to 0.01458 while the fast correction was active. After 400 A switch-back observations, the gate closed in all 20 seeds and A MAE recovered to 0.00516; B performance reverted to frozen-model accuracy. This is a useful detection result but not simultaneous multi-regime memory. A second integrated run 48879551692 is validating the side-effect-free evaluation instrumentation correction. Full results: RESULTS-PREDICTION-ERROR-DUAL.md.

## Next experiment
Test a minimal context-indexed fast-memory bank: preserve one compact residual learner per detected regime, use prediction-error dynamics to trigger a candidate context, and select/reuse a context by comparing its one-step prediction consequences. Keep the slow base immutable, limit memory to a small fixed number of contexts, avoid full-history replay, and test A→B→A→B recurrence plus an unseen third regime. Explicitly compare against the single-fast-pathway model, report false context creation, context-selection accuracy, memory use, adaptation speed and old/new regime retention. Use only online observed outcomes for context selection; held-out streams remain evaluation-only.


## Context-indexed fast-memory experiment (implementation added; validation pending)
A bounded context bank is implemented for B→A→B→C recurrence under one fixed sensor mapping and three distinct transition regimes. It retains an immutable A slow model plus at most two compact fast residual contexts. After each prediction/outcome pair, all stored contexts receive an error score; the lowest-error context is selected for the next prediction. A new context is created only after 12 consecutive high-error observations and only while capacity remains. Only the selected non-base context updates. Regime labels are benchmark-only; held-out A/B/C streams are evaluation-only. No replay or retained observation rows. Single-fast-pathway comparison, context creation/reuse, held-out accuracy and parameter count are reported. Protocol: CONTEXT-MEMORY-TEST.md. Results pending integrated CI.


## Context-indexed fast-memory result (validated)
Integrated CI run 48881867664 / run 196 passed all 20 workflow steps. Across 20 seeds, the bounded bank processed B→A→B→C with three contexts maximum (base A plus two fast slots), 528 scalar parameters and zero retained observation rows. Sequence MAE for context bank vs single fast pathway: B first 0.02035 vs 0.01683 (first-encounter cost); A return 0.00537 vs 0.00688; B recurrence 0.01498 vs 0.01616; C unseen 0.02421 vs 0.02787. The B context was created on first B in 16/20 seeds, only on B recurrence in 3/20, and not as a B-labelled context in 1/20. A C context was created in 19/20 seeds. B context selected for 77.6% of B recurrence observations. Matched-context held-out MAE: A 0.00518 (20 seeds), B 0.02216 (16 seeds), C 0.01469 (19 seeds). No replay/retained rows; slow A pathway immutable. This is partial context reuse, not robust context recognition: first-time B is worse, duplicate contexts still occur in 2/20 seeds, and selection is imperfect. Full results: RESULTS-CONTEXT-MEMORY.md.

## Next increment
Improve context selection and duplicate prevention without adding more than a fixed small memory bank. Investigate context-specific predictive-error signatures/likelihoods and confidence margins, and test with longer switches, noisy transitions and a fourth regime after capacity is full. Keep prequential prediction-before-outcome, use labels only for post-hoc scoring, and compare against the current context bank and single-fast-pathway baseline. Do not expand to a large model or full replay.


## Causal-composition increment (implementation added; validation pending)
A small four-state/three-action world exposes only current state, randomized action and next state. Training contains no-op and isolated single-action interventions; simultaneous action combinations are excluded until evaluation. A one-pass normalized-LMS state/action predictor is compared with action-blind and action-channel-shuffled controls on unseen pair and triple combinations. The learner receives no true effect matrix or causal-link labels, retains 32 scalar parameters and zero observation rows. This tests whether learned isolated action effects compose under a deliberately additive world; it does not establish autonomous causal-graph discovery. Protocol: CAUSAL-COMPOSITION-TEST.md. Results: RESULTS-CAUSAL-COMPOSITION.md. Integrated 20-seed CI validation pending.

## Next after causal-composition validation
If the additive learner beats both controls, retain it as a baseline and test a harder world with nonlinear interactions or partial observability. If it fails, inspect the predeclared metrics and correct the implementation before increasing complexity. Do not expand the model size or claim general causal reasoning from this first test.


## Validated causal-composition result
Integrated CI run 48885039851 / run 215 passed all 21 workflow steps, including the 20-seed benchmark. The learner trained on 1,600 no-op/isolated-action transitions per seed and predicted held-out two-action combinations at MAE 0.01681 (95% CI 0.01626–0.01736) and three-action combinations at 0.02105 (0.02049–0.02162). Action-blind controls scored 0.16731 and 0.19491; shuffled-action controls scored 0.22400 and 0.28120. Mean action-effect coefficient error was 0.001872. The model used 32 parameters and retained zero observation rows. This validates composition in the deliberately additive world, not autonomous causal discovery. Full protocol and results: CAUSAL-COMPOSITION-TEST.md and RESULTS-CAUSAL-COMPOSITION.md.

## Next increment
Preserve the additive result as a fixed baseline. Add a controlled nonlinear interaction between selected simultaneous actions, with those combinations withheld from training. Test whether the learner detects additive-model failure and can learn the interaction from a small number of observed joint outcomes without degrading previously learned single-action effects. Keep the experiment small, prequential and held-out-safe.


## Nonlinear interaction increment (validated)
A frozen, previously validated additive learner is supplemented with a separate 12-parameter pairwise residual head. After 1,600 isolated/no-op training transitions, it receives 40 joint outcomes involving actions 0 and 1; only the residual head updates. Across 20 seeds, pair MAE improves from 0.04368 (frozen additive) to 0.02925 after 5 examples and 0.02657 after 40; the learned interaction coefficient reaches 0.1140 against a true 0.11. Single-action MAE remains 0.01149. Total model size is 44 parameters and zero retained rows. Integrated workflow #236 passed all 22 steps: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48886598634. This demonstrates adaptation to a supplied pairwise feature family, not autonomous feature invention. Protocol: NONLINEAR-INTERACTION-TEST.md. Results: RESULTS-NONLINEAR-INTERACTION.md.

## Following increment: small end-to-end learning environment
Once nonlinear adaptation passes, connect the existing capabilities into one tiny persistent environment:
- Observe a compact state and choose among a few actions.
- Predict candidate outcomes using the learned model before acting.
- Select an action using a simple goal/reward rule.
- Observe the real outcome and update prediction errors/interaction memory.
- Persist model parameters and compact learned knowledge to SQLite; restart and verify retained knowledge.
- Evaluate on a held-out sequence and a changed rule, without labels or external pretrained model.
Keep this as a small end-to-end vertical slice rather than adding more isolated benchmark families.


## End-to-end local learning agent (validated)
A local Node.js agent combines online learning, model-based action choice, evaluation and SQLite persistence in one loop. Integrated Node 24 workflow #268 passed all tests: 38/38 world-model tests, 16/16 dedicated end-to-end checks and the local demo. The agent learned a seven-parameter predictor from 240 exploratory transitions, then used it to select 12 goal-directed actions. Goal distance fell from 0.65 to 0.00391; mean prequential MAE was 0.06797. SQLite retained 252 updates and 252 experience records; reopening restored the model and exact predictions. A second run continues learning without replaying bootstrap data. The local database is brain-os.sqlite (override with BRAIN_OS_DB). No LLM/Qwen is used. Protocol: END-TO-END-AGENT-TEST.md. Results: RESULTS-END-TO-END-AGENT.md.
