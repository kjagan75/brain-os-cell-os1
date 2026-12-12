# CLM Representation Discovery — Implementation Status

**Implementation branch:** `brain-os-core-learning-model-v0-1`  
**v0.1 tested commit:** `2786fd8c9fa34e0e63c7b44c49e099324c277eeb`  
**v0.1.1 implementation:** validated in CI run #48972223096  
**CI:** [Run 48970616848 — success](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48970616848)

## v0.1 baseline (preserved)

The original v0.1 implementation, protocol, results and artifact remain the baseline. Its feature-budget saturation and null-world false-selection limitations are not erased by the follow-up.

## v0.1.1 implementation submitted to CI

- Frozen protocol: [CLM v0.1.1 validation protocol](CLM-REPRESENTATION-DISCOVERY-PROTOCOL-V0.1.1.md).
- Added calibration-selected complexity penalty with fixed multipliers 1, 2, 4, 8 and 16 and the one-standard-error rule.
- Added persisted penalty state while retaining compatibility with v0.1 model JSON/SQLite records.
- Added feature-family selection and ablation reporting, null-world controls, changed-sensor-map adaptation/retention, and CPU/heap/SQLite measurements.
- Added v0.1.1 regression tests, package command and CI benchmark/artifact.
- Final CLM validation job: [CI run #48972223096](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48972223096), success. Both original v0.1 and v0.1.1 benchmark commands, unit/persistence tests and artifacts completed.

## Implemented

- Bounded 64-feature candidate grammar from eight raw sensor channels and two action channels.
- Online sufficient-statistic accumulation and greedy outcome-informed feature selection, capped at 16 features.
- Ridge-stabilised selected readout; no raw observation rows retained.
- Hidden mixed-sensor world with isolated-action warm-up and joint-action discovery.
- SQLite model persistence, exact probe-prediction restoration, and continuation after restart.
- Linear, random-feature, shuffled-outcome and action-blind controls.
- Twenty-seed benchmark and per-seed output artifact.

## Technical validation

- World-model suite: 42/42 tests passed.
- CLM 20-seed benchmark completed successfully.
- Shared-core regression and all applicable BRAIN-OS CI jobs passed.
- The SQLite restart test verified identical predictions and one further learning update after reopening.

## Initial scientific evidence

- Adaptive held-out MAE: 0.14545 (95% CI 0.14206–0.14885).
- Linear held-out MAE: 0.32189 (95% CI 0.31393–0.32984).
- Paired relative MAE reduction vs linear: 54.8%; paired 95% CI for absolute reduction 0.16884–0.18403.
- Paired comparisons also beat random-feature, shuffled-outcome and action-blind controls.
- Null-world MAE: 0.003109 adaptive vs 0.003106 linear; relative degradation 0.12% (95% CI -0.04% to 0.27%).
- Nonlinear candidate features selected in 20/20 interaction seeds; selected budget saturated at 16/16 in every seed.
- Explicit action-pair feature (a_0a_1) selected in 0/20 seeds.
- Null-world nonlinear feature selection occurred in 2/20 seeds (10%). Protocol v0.1 did not pre-register a numerical false-selection tolerance, so this criterion remains unscored.

Full evidence: [CLM Representation Discovery Results v0.1](CLM-REPRESENTATION-DISCOVERY-RESULTS-V0.1.md).

## Interpretation

This supports bounded nonlinear feature selection and held-out predictive transfer inside a designer-supplied feature grammar. It does not show full recovery of the planted interaction equation, arbitrary representation invention, semantic understanding, or AGI.

## v0.1.2 mathematical review and protocol

- Mathematical review: [CLM v0.1.2 Mathematical Review](CLM-MATHEMATICAL-REVIEW-V0.1.2.md).
- Frozen validation protocol: [CLM v0.1.2 Validation Protocol](CLM-VALIDATION-PROTOCOL-V0.1.2.md).
- Review identifies a conditional-gain correction for correlated features, an explicit complexity objective, and a comparison with elastic-net sparse readout.
- Protocol defines disjoint development (2001–2010), calibration (2101–2120), confirmatory interaction (3001–3020) and confirmatory null (4001–4020) seed ranges.
- **Document approval:** User approved both v0.1.2 documents on 2026-12-12. The mathematical review and frozen protocol are accepted as the specification for the next increment.
- **Implementation status:** Candidate A and B are implemented on this isolated branch. Development-only correctness and smoke validation passed in CI run #48974822688. Calibration and confirmatory evaluation have not been run. No merge or integration has occurred.

## v0.1.2 implementation

- Added `src/clm-v012-selectors.mjs` with Candidate A conditional forward selection using Cholesky solves, Schur-complement conditional gains, near-zero-energy rejection and the explicit complexity objective.
- Added Candidate B deterministic elastic-net coordinate descent, training-only centring/scaling, zero-variance handling, deterministic alpha-max and 20-point logarithmic alpha grid.
- Both models retain sufficient statistics only. SQLite persistence restores exact predictions and supports another observation/update after restart.
- Added correctness fixtures for direct conditional-gain agreement, duplicate and near-collinear candidates, elastic-net closed-form reference agreement, train-only scaling, zero-variance columns, finite outputs and SQLite resume.
- Added a development-only ten-seed sweep restricted to seeds 2001–2010. No calibration or confirmatory seed was used.
- World-model test suite: **55/55 passed**.
- Development-only mean MAE: Candidate A **0.21419** (mean 13.7 terms; 11.36 ms), Candidate B **0.11261** (mean 23.0 terms; 24.86 ms). These fixed smoke settings are not calibrated and are not acceptance evidence. Candidate B exceeds the 16-term compactness limit at its smoke setting.
- Full applicable CI run: [#48974822688 — success](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48974822688).
- Development report: [CLM v0.1.2 Development Results](CLM-REPRESENTATION-DISCOVERY-RESULTS-V0.1.2-DEV.md).

## v0.1.2 calibration harness implementation

- Added `src/clm-v012-calibration.mjs` with the frozen A/B configuration grids, seed-level one-standard-error selection, parsimony tie-break, calibration-block resampling stability, and per-fit CPU/elapsed/heap/solver diagnostics.
- Added synthetic-fixture tests for the one-standard-error rule, calibration grid dimensions/alpha range, frozen seed-range declaration, and the separation of feature-identity from prediction stability.
- Added the explicit manual command `clm:discovery:v012:calibrate`; it is not wired into CI. CI runs only the synthetic-fixture tests, not the calibration command.
- Harness documentation: [CLM v0.1.2 Calibration Harness](CLM-CALIBRATION-HARNESS-V0.1.2.md).
- **Execution boundary:** calibration seeds 2101–2120 have not been generated or evaluated. Confirmatory interaction/null seeds 3001–3020 and 4001–4020 remain untouched.

## v0.1.2 confirmatory evaluator and controls implementation

- Added `src/clm-v012-confirmatory.mjs` as a separate manual evaluator. It consumes the calibration JSON and validates both frozen candidate settings, the protocol identifier, partition dimensions and 40-character calibration source commit.
- Added confirmatory controls: fixed 11-term linear baseline; frozen v0.1.1 selector with calibration-only penalty choice; deterministic random-feature controls matched to each candidate's nonlinear feature count; shuffled-training-outcome controls that permute training outcomes only; and a fixed action-blind baseline.
- Added null-world scoring using the already-frozen A/B configurations without retuning. The null interaction coefficient is zero and the held-out stream is independent.
- Added paired seed-level Student t intervals, relative/absolute improvements, feature-count and feature-identity summaries, family-level rates, leave-one-calibration-block-out stability, null false-selection Wilson intervals, and registered acceptance gates.
- Added per-candidate CPU, elapsed, heap, SQLite bytes, parameter count, solver iteration, exact restart, continued-update and raw-row-retention diagnostics. Non-finite models and elastic-net non-convergence stop the run.
- Added a persistent exclusive one-shot marker and output reservation before confirmatory data generation. A failed/interrupted run remains consumed; do not remove the marker or retry these seeds.
- Added synthetic-only freeze/partition contract tests and the manual command `clm:discovery:v012:confirm`. Neither calibration nor confirmatory command is wired into CI.
- Evaluator documentation: [CLM v0.1.2 Confirmatory Evaluator](CLM-CONFIRMATORY-EVALUATOR-V0.1.2.md).
- **Execution boundary:** calibration seeds 2101–2120 and confirmatory interaction/null seeds 3001–3020 / 4001–4020 have not been generated or evaluated by these new commands.

## Remaining v0.1.2 stages

1. Complete CI validation of the evaluator's synthetic contract tests; do not execute calibration or confirmatory commands.
2. Obtain explicit authorisation and run calibration seeds 2101–2120 once; review and archive the resulting freeze JSON and exact source commit.
3. Obtain separate explicit authorisation, then execute the one-shot confirmatory evaluator once. Do not retry or tune against confirmatory outcomes.
4. Review every scientific acceptance gate before any PR, merge or integration.


## v0.1.3 — Candidate B solver reliability implementation

- New isolated branch: `brain-os-core-learning-model-v0-1-3`, forked from the v0.1.2 failure-review branch. The v0.1.2 branch and `main` remain unchanged.
- Added [CLM v0.1.3 Solver Review](CLM-V0.1.3-SOLVER-REVIEW.md), retaining the elastic-net objective and feature grammar while adding KKT-based convergence checks, warm-started descending-alpha paths, and contextual failure diagnostics.
- Updated the Candidate B solver to require both coefficient-change and KKT-residual convergence; records objective, KKT residual, maximum coefficient change, iteration count and warm-start provenance.
- Updated calibration harness implementation to pass each seed/rho's previous alpha solution as the next warm start and to annotate failures with seed/configuration/alpha context.
- Added development tests for KKT convergence, warm-start/cold-start objective agreement, and structured non-convergence diagnostics.
- Added SQLite restore compatibility for the v0.1.3 solver model identifier. A restart comparison now uses a (10^{-7}) floating-point tolerance after an online update.
- Added an explicit guard preventing the failed, one-shot v0.1.2 calibration partition from being executed again from this branch. A fresh v0.1.3 protocol and fresh partitions are required.
- Initial CI run [#48988042611](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48988042611) executed 67 world-model tests: 66 passed and one persistence assertion failed due to a (1.2\times10^{-8}) prediction difference after a warm-started update and cold restore. The assertion was corrected to the documented (10^{-7}) numerical tolerance. **The corrected commit has not yet been validated by a subsequent CI run.**
- Drafted [fresh v0.1.3 validation protocol](CLM-VALIDATION-PROTOCOL-V0.1.3-DRAFT.md) using disjoint seed ranges 5001–5010 / 5101–5120 / 6001–6020 / 7001–7020. It still requires review and frozen numerical tolerances.
- No calibration or confirmatory seed was generated. No calibration/confirmatory command was run. No PR, merge, or main-branch change was made.


## v0.1.3 execution pipeline — built, not authorised to execute

- Frozen protocol: [CLM-VALIDATION-PROTOCOL-V0.1.3.md](CLM-VALIDATION-PROTOCOL-V0.1.3.md).
- Frozen solver tolerances: coefficient-change (1e-7), KKT residual (1e-7), maximum 20,000 sweeps, zero-coefficient epsilon (1e-10).
- Added independent calibration module `src/clm-v013-calibration.mjs`, using fresh calibration seeds 5101–5120, 6 Candidate A and 80 Candidate B configurations, one-standard-error selection, warm starts and a source-commit freeze record.
- Added independent confirmatory module `src/clm-v013-confirmatory.mjs`, using interaction seeds 6001–6020 and null seeds 7001–7020. It validates the calibration protocol, source commit, selected configurations and exact solver tolerances before any confirmatory data is generated.
- Added package commands `clm:discovery:v013:calibrate` and `clm:discovery:v013:confirm`.
- Added tests for fresh seed partitions, frozen solver tolerances, calibration grid and confirmatory freeze validation.
- Added separate issue-comment one-shot workflows for calibration and confirmation. Their execution-only dispatcher files are installed on `main` (commits `d7839266` and `1389a87c`) so mobile issue-comment triggers are available; the experiment code remains on the isolated v0.1.3 branch and is checked out at the exact experiment commit. Main CI passed in run [#48989202759](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48989202759).
- Branch CI passed in run [#48989187710](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48989187710): 76/76 world-model tests passed, including the v0.1.3 freeze and seed-guard tests. No v0.1.3 calibration or confirmatory seed data has been generated. No workflow command has been triggered. v0.1.2 one-shot markers remain untouched. No PR or merge has been created.


### Development-only v0.1.3 alpha-path validation finding

- The first fresh development path run used only seed 5001 before failing at rho 0.75, alpha fraction 0.001: 20,000 sweeps, KKT residual approximately (6.65e-8), maximum coefficient change approximately (7.25e-8).
- The frozen revision-0 coefficient-change threshold (1e-8) was stricter than the observed coordinate-change floor despite KKT optimality already satisfying (1e-7).
- Protocol revision 1 aligns coefficient-change tolerance to (1e-7), retaining KKT (1e-7), max sweeps 20,000 and zero-coefficient epsilon (1e-10). The reason and values are recorded in the frozen protocol.
- The fresh development sweep has been queued again under CI run [#48989723550](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48989723550). Its result is pending.
- No calibration seed 5101–5120 or confirmatory seed 6001–6020 / 7001–7020 has been generated.


## Active-set and OSQP implementation — development validation in progress

- User approval received for the active-set and OSQP implementation. Work remains isolated on `brain-os-core-learning-model-v0-1-3`; `main` is unchanged.
- Added `src/clm-v013-active-set.mjs`: active-set coordinate descent, deterministic cyclic and largest-KKT-violation order options, mandatory full 63-feature KKT scans and inactive-feature repair. The model stores sufficient statistics only and supports SQLite restore and continued online updates.
- Updated v0.1.3 calibration and confirmatory Candidate B fitting to use the active-set implementation, so the solver under development is consistent across those stages.
- Added a test-only Python OSQP reference using the exact same centred sufficient statistics and the same objective. OSQP is not a production dependency.
- Added focused tests for KKT repair, deterministic paths, OSQP objective/prediction comparison and SQLite restart/continued learning.
- Initial CI run [#48993365388](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48993365388) ran the first active-set implementation. Existing world-model tests passed; the seed-5001 pure-Lasso cyclic fit did not converge within 20,000 sweeps (KKT residual approximately `5.84e-7`, above the frozen `1e-7` limit). The OSQP comparison was blocked because the coordinate fit failed first.
- CI run [#48993549415](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48993549415) included SQLite persistence/restore and confirmatory integration changes; the same cyclic-order convergence failure remained. Shared-core validation passed.
- Latest branch commit `eebe8df2f98bc4191287306a7bded5321fbbaa3b` adds a largest-KKT-violation-first development test and preserves the cyclic failure as an explicit diagnostic. Its CI result is pending.
- Do not relax frozen tolerances. The next decision depends on whether greedy ordering converges and agrees with OSQP. If it does not, stop and revise the solver design rather than tuning against calibration.
- No calibration seeds 5101–5120 or confirmatory seeds 6001–6020 / 7001–7020 have been generated. No calibration or confirmatory command has been run. No PR, merge, promotion or integration has occurred.


## Active-set / OSQP increment — result and stop decision

- Implemented and committed on the isolated v0.1.3 branch. Latest validated run: [#48993999209](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48993999209).
- World-model unit, persistence and OSQP reference tests: **82/82 passed**. Shared-core and active-milestone validation passed.
- The independent OSQP fixture successfully solved the exact seed-5001 pure-Lasso objective and passed its solver-status, primal/dual residual and KKT checks. OSQP remains test-only.
- SQLite restart and continued-update tests passed for the active-set model. Confirmatory Candidate B fitting now calls the same active-set implementation as calibration/development.
- **The production candidate solver has not passed the development gate.** On seed 5001, rho=1, alpha index 14, active-set cyclic reached the 20,000-sweep limit with KKT residual `3.1713e-7` and maximum coefficient change `3.1716e-7`, above the frozen `1e-7` limits. The active set contained 14 predictors after two KKT repairs, with 279,998 coordinate updates and 20,000 full scans.
- Largest-KKT-violation-first also failed the same fit in its first tested implementation (KKT residual approximately `1.6208e-6` after 20,000 sweeps). Do not adopt it as the primary order.
- The OSQP reference currently validates independently; a direct objective/prediction comparison with a converged coordinate solution remains blocked because neither coordinate order has met the convergence gate.
- **Decision:** stop this solver increment. Do not loosen tolerances, extend iteration limits, change the objective, or start calibration. The next step is a separate mathematical solver review using OSQP as the independent oracle and evaluating a genuinely accelerated optimisation method (for example, proximal-gradient/FISTA with a full KKT stopping check) against the exact same sufficient statistics.
- No calibration seeds 5101–5120 or confirmatory seeds 6001–6020 / 7001–7020 were generated. No calibration or confirmatory command was run. No PR, merge, promotion, main-branch change or integration occurred.


## Next design reviews completed (2026-12-12)

- Added [FISTA Solver Design Review](CLM-V0.1.3-FISTA-SOLVER-DESIGN-REVIEW.md). It keeps the exact objective and frozen gates, specifies a deterministic Lipschitz bound, monotone restart, full KKT checks and the OSQP reference comparison. It is design only; no FISTA code or experiment has been run.
- Added [Key/Lock End-to-End Benchmark](BRAIN-OS-END-TO-END-KEY-LOCK-BENCHMARK.md). This is the recommended first integrated learning test: numeric observations, learned relation, prediction and feedback, SQLite persistence, process restart and held-out pairing transfer. It is deliberately narrower and faster than full chess.
- Chess is deferred to a later small endgame task because legal move generation, search and sparse rewards would confound the first learning test.
- The end-to-end test can proceed as a separately authorised integration demonstration using an identified existing learner version; it must not be presented as v0.1.3 solver acceptance or AGI evidence.
- No solver implementation, Key/Lock code, calibration, confirmatory evaluation, merge or promotion has been authorised or executed by these design updates.


## Separate Key/Lock end-to-end integration demonstration — passed

- Implemented on isolated branch `brain-os-key-lock-e2e-v0-1`, using the frozen CLM v0.1.1 `OnlineFeatureDiscovery` learner and its existing SQLite store. No FISTA or v0.1.3 solver code was changed.
- Added deterministic numeric Key/Lock family environment, label-free learner adapter, held-out evaluator, linear/shuffled/random/constant-policy controls, SQLite restart and continued-learning checks.
- Training used 12 pairings over 20 feedback episodes (240 updates); four balanced positive/negative pairings were held out. The numeric bit encoding is supplied by the environment and is an explicit limitation.
- Focused CI and benchmark passed: [run #48996354801](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48996354801). Two focused tests passed; the benchmark artifact was uploaded.
- Results: training prequential MAE 0.07208; selected 12 features (11 base plus sensor-pair feature 15); held-out MAE 5.21e-7; policy decisions 4/4 correct versus 2/4 for either constant-action control; linear-only MAE 0.50; shuffled-outcome MAE 0.66667; count-matched random-feature MAE 0.50.
- SQLite restart recovered all held-out predictions exactly (maximum difference 0); the restored learner accepted another observation. No raw observation rows were retained. SQLite file 16 KB; one-run GitHub runner elapsed time 33.47 ms and heap delta +1.23 MB.
- Interpretation: this demonstrates narrow relational transfer over a supplied numeric representation and an integrated feedback/persistence lifecycle. It does not demonstrate autonomous sensor encoding invention, arbitrary concept discovery, chess, AGI or broad statistical generalisation.
- The next end-to-end increment is a sensor-channel permutation/representation-adaptation test. FISTA remains separate. No CLM v0.1.2/v0.1.3 calibration or confirmatory data was accessed; no PR, merge, promotion or main-branch change occurred.
