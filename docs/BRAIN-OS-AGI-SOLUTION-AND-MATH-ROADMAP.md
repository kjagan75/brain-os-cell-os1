# BRAIN-OS — AGI Research Solution and Mathematical Roadmap

Date: 2026-12-13  
Status: research roadmap; capabilities are classified as demonstrated, partial, or unproven.  
Branch: `brain-os-agi-solution-roadmap`  
Parent: `brain-os-e2e-10-3-calibration-missingness` (PR #132, draft and unmerged).  
This document does not approve or perform any merge.

## 1. Objective and scientific standard

Build a low-cost, CPU-first learning system that can acquire useful internal representations from experience, build and revise predictive models of its environment, choose informative actions, retain knowledge, transfer it to unfamiliar tasks, and improve from feedback. An LLM may be an optional language interface or teacher, but must not be the hidden source of the system's learned world model or decision competence.

A breakthrough claim requires all of the following:
- a predeclared task and held-out evaluation;
- a simple baseline and an ablation;
- repeated independent seeds or tasks;
- uncertainty intervals and error analysis;
- no train/test leakage;
- reproducible code, tests, and retained evidence;
- an explicit statement of what the result does not establish.

A successful narrow experiment is evidence for that capability only, not for AGI.

## 2. Current evidence-based position

| Capability | Current evidence | Classification / remaining gap |
|---|---|---|
| Experience learning and persistence | End-to-end local agent learns online, stores compact experiences and model updates in SQLite, and restores predictions after restart | Demonstrated in a small controlled environment |
| Latent representation | E2E-4 learns a compact PCA representation from mixed sensor channels and predicts a synthetic linear world | Partial; representation family and variance threshold are supplied |
| Prediction and action | Local agent and E2E-4 plan actions against bounded goals | Demonstrated in controlled worlds; no broad transfer |
| Nonlinear mechanism learning | E2E-7 bounded polynomial family; E2E-7.1 discriminative intervention and selective retention | Partial; candidate families are supplied |
| Information-driven experiments | E2E-6 improves coefficient RMSE over specified baselines in a bounded linear setting | Positive bounded result; not general experiment design |
| Causal structure and change detection | E2E-8/9 recover small supplied-candidate synthetic graphs and localise a changed edge | Strong bounded result; not open-world causal discovery |
| Hidden-world / partial observation | E2E-10 through E2E-10.3 test three synthetic worlds, leakage, held-out performance, calibration, MNAR sensitivity and bounded Bayesian intervention allocation | Partial; evidence is limited to declared synthetic worlds and finite hypothesis families |
| Neuron / reservoir mechanisms | R001 fixed reservoir showed delayed-bit recall advantage; R002 adaptive Oja configuration lost to fixed control; EHN-1 has a narrow association/recall demo and ablation results | Research candidates only; no evidence they improve the integrated cognitive system |
| Language and semantic knowledge | Thirukkural/Qwen workflow is an optional provider-backed task path; live provider execution and independent semantic validation remain separate gates | Not yet evidence of independent language learning |
| Generalisation across domains | No convincing held-out cross-domain transfer result yet | Unproven |
| General autonomous reasoning | No robust, independently evaluated open-ended task suite yet | Unproven |
| AGI | No evidence currently meets this standard | Not demonstrated |

The recent E2E-10.2 evaluation reported 100% classification on its 120 synthetic cases, but its confidence ECE was 0.208415. Its adaptive sample-balance allocation had higher mean absolute effect error than random allocation (0.0295538 vs 0.0116893). Preserve both results: calibration is weak and the tested adaptive heuristic lost.

At the time of this roadmap, PR #132 (E2E-10.3) is open/draft and its exact-head Actions run #49045896116 failed in the unit/integration test step. Benchmark, held-out evaluation and artifact steps were skipped. Treat this as the immediate engineering blocker; do not describe E2E-10.3 as validated.

## 3. Proposed integrated cognitive architecture

The system should remain small and compositional. Each module has an explicit input, output, state, and test. Avoid adding biological complexity unless an ablation demonstrates measurable value.

1. **Perception / encoding:** convert raw observations into compact state features and uncertainty.
2. **Representation learner:** discover reusable latent factors and relationships without access to simulator truth.
3. **Episodic memory:** persist timestamped observations, actions, outcomes, provenance and confidence in SQLite.
4. **Semantic / relational memory:** maintain reusable entities, attributes, relations and learned concepts; begin with transparent SQLite tables/graph relations rather than introducing a graph database requirement.
5. **World model:** predict state changes under candidate actions and represent residual error / uncertainty.
6. **Causal and intervention learner:** distinguish correlation from intervention-supported effects, while exposing identifiability and missing-data limits.
7. **Experiment selector:** choose actions by expected information gain only when its explicit hypothesis model is adequate; otherwise use a random or safe baseline.
8. **Planner / controller:** evaluate short action sequences against goals, cost, risk and uncertainty.
9. **Metacognitive monitor:** detect novelty, prediction error, low confidence, conflicting memories and out-of-distribution inputs; trigger abstention or further experiments.
10. **Language interface:** optional Qwen/LLM adapter for natural-language input/output. Provider-generated content remains unverified until checked against memory, evidence or independent evaluation.

Data flow:

`observation -> representation -> memory/world model -> prediction -> action selection -> outcome -> learning -> persistent memory`

The cycle must run end-to-end without requiring an LLM call. Language is an interface and a task domain, not the cognitive engine.

## 4. Mathematical model catalogue

These are the target mathematical contracts. Existing implementations must be labelled separately from proposed extensions.

### M1 — Online state representation

Let observation be (o_t), action (a_t), and latent representation (z_t):

`z_t = f_theta(o_t, m_{t-1})`

where (m_{t-1}) is relevant retrieved memory. The representation should preserve information needed for prediction and control, not merely maximise reconstruction.

A practical first objective:

`L_repr = lambda_pred * L_pred + lambda_rec * L_rec + lambda_sparse * ||z_t||_1 + lambda_stable * L_stability`

- (L_pred): prediction-relevant information loss.
- (L_rec): optional reconstruction diagnostic, not the sole objective.
- sparsity: encourages compact factors.
- stability: penalises unnecessary representation drift on retained tasks.

Status: PCA/linear latent representations have been tested in E2E-4. Jointly learned, task-relevant, continually adapting representations are not established.

### M2 — Predictive world model

`z_(t+1) = g_phi(z_t, a_t) + epsilon_t`

Train with prequential prediction loss:

`L_world = sum_t w_t * rho(z_(t+1) - g_phi(z_t,a_t))`

where (ho) may be squared or robust Huber loss and (w_t) can reflect observation reliability. Evaluate against persistence, action-blind, shuffled-action and simple linear baselines.

Status: linear dynamics and a bounded pairwise interaction residual have been tested. Open-ended nonlinear dynamics discovery is not established.

### M3 — Uncertainty and calibration

For prediction mean (hat y_t) and variance (s_t^2), use a proper probabilistic score where a distributional model is justified:

`L_NLL = 0.5 * [log(s_t^2) + (y_t - yhat_t)^2 / s_t^2]`

For event confidence (p_i), evaluate Brier score:

`Brier = mean((p_i - y_i)^2)`

Also report log loss, reliability bins, ECE, coverage, selective accuracy and confidence intervals. Calibration must be fitted on a separate calibration set and assessed once on untouched final evaluation data.

Status: current E2E-10 confidence is heuristic; ECE 0.208415. PR #132 proposes isotonic calibration, but it has not passed CI or final held-out evaluation.

### M4 — Causal effect estimation and missingness

For randomized action (A in {-1,+1}), a simple bounded treatment-effect estimate is:

`tau_hat = mean(Y | do(A=+1), observed) - mean(Y | do(A=-1), observed)`

This is reliable only under assumptions that make observed outcomes representative within each randomized arm. If observation depends on the unobserved outcome (MNAR), complete-case estimates can be biased.

Therefore report arm-specific observation rates, complete-case bias against simulator truth (evaluation only), and a predeclared sensitivity interval over plausible missing outcomes. If the sign or conclusion changes within the sensitivity range, output “sensitivity-dependent / undetermined” rather than a confident causal claim.

Status: E2E-8/9/10 validate narrow intervention-based mechanisms. MNAR robustness is not yet demonstrated.

### M5 — Bayesian hypothesis update and information gain

For a declared finite hypothesis set (H), update only from learner-visible data:

`P(H_j | D) proportional_to P(D | H_j) P(H_j)`

For candidate action (a), expected information gain is:

`EIG(a) = H[P(H|D)] - sum_y P(y|a,D) * H[P(H|D,a,y)]`

Include missingness as an outcome in the predictive distribution:

`y in {observed outcome bins, missing}`

Choose the action with maximum EIG only within the declared hypothesis family and under equal-budget comparison with random allocation. The policy must not access world labels, latent values, or simulator equations unavailable to the learner.

Status: E2E-6 tests bounded information gain. E2E-10.3 proposes a more explicit Bayesian selector; not yet implemented/validated.

### M6 — Continual learning and selective retention

For new task (k), optimise current-task loss while measuring retained-task loss:

`L_total = L_new + lambda_retain * sum_(j<k) omega_j * L_j`

A practical first implementation can use frozen stable modules plus small task/residual adapters. Promotion requires:
- held-out gain on the changed task;
- no unacceptable regression on unchanged tasks;
- equal data/compute budgets for warm-start and reset baselines;
- ablation of the retention mechanism.

Status: selective update and retention were demonstrated in small synthetic mechanisms. Broad continual learning and catastrophic-forgetting resistance are unproven.

### M7 — Goal-directed planning

For horizon (h), evaluate candidate action sequences:

`a*_(t:t+h) = argmin sum_(i=0..h) [goal_cost(z_(t+i)) + lambda_a * action_cost(a_(t+i)) + lambda_r * risk(z_(t+i))]`

Use the learned world model for prediction, replan after each observation, and compare with random and greedy baselines. Do not treat simulator access to future states as planner input.

Status: short-horizon planning works in controlled environments; robust planning under uncertainty and changing goals remains open.

### M8 — Meta-learning / self-improvement gate

A system change is an improvement only if it improves a predeclared held-out metric across independent tasks without unacceptable regressions:

`Delta = metric(candidate) - metric(baseline)`

Report paired task/seed differences and uncertainty. No self-modification or model promotion solely because training loss decreases. The system proposes; the validation harness decides.

Status: the research process already preserves negative results and uses controlled comparisons; autonomous validated self-improvement is not implemented.

## 5. Mathematical models and neuron decision

Do not invent new neuron types as the next default action. The current evidence does not show that EHN-1 or adaptive reservoir dynamics improve the integrated agent over simpler controls.

Keep these as optional, isolated candidates:
- fixed recurrent reservoir as a compact temporal feature generator;
- EHN-1 hybrid spiking/plastic neuron as an alternative temporal/association module;
- ordinary online linear / nonlinear predictors as mandatory controls.

A neuron/model is promoted only if it wins a paired, multi-seed, held-out test on a task that requires its proposed capability, while preserving CPU/RAM limits and retained-task performance. The failed R002 adaptive configuration and neutral EHN ablation remain in the record.

## 6. Agile delivery plan — end-to-end first

Use one active integration objective at a time. Every increment ends in a runnable task, a held-out test, persisted knowledge, and a concise result. Keep experiments isolated and merge only after explicit approval.

### Sprint 0 — Stabilise current evidence (immediate)
- [ ] Inspect and fix the failing unit/integration test in PR #132 at exact head `191ecc82353fcb9ddf14efce3f6123f6b1a9f3` (verify the exact SHA from GitHub before editing; recorded branch head is `191ecc82353fcb9ddf14efce3f6123f6b1a9f3`).
- [ ] Rerun exact-head CI; do not interpret skipped benchmark steps as passes.
- [ ] Audit isotonic calibration for edge cases, ties, empty/imbalanced bins and out-of-range confidence.
- [ ] Complete MNAR sensitivity analysis and Bayesian EIG only after the calibration tests pass.
- [ ] Run untouched final evaluation seeds; retain all artifacts and negative results.

Exit: E2E-10.3 exact-head CI passes and its three workstreams have independent measured outcomes.

### Sprint 1 — One integrated learning loop in a richer world
- [ ] Combine representation, world model, memory, prediction, action selection and SQLite restart in one multi-variable environment.
- [ ] Include competing goals, noisy/partially missing observations and a changed mechanism.
- [ ] Compare against persistence, action-blind, random-action and simple linear controls.
- [ ] Demonstrate that learning continues after restart without replaying the full history.

Exit: one command/workflow runs observe → learn → remember → predict → act → evaluate → restart → continue, with held-out evidence.

### Sprint 2 — Transfer, not another isolated demo
- [ ] Train on one set of environment layouts/mechanisms and evaluate on unseen combinations.
- [ ] Change one mechanism and test selective adaptation while preserving unchanged knowledge.
- [ ] Include a new task whose useful representation is not explicitly supplied.
- [ ] Compare frozen representation, learned representation and shuffled/ablated representation.

Exit: reproducible improvement over controls on genuinely held-out task combinations.

### Sprint 3 — Language as a learned task
- [ ] Use Thirukkural Tamil-to-English as a transparent end-to-end task with source text, candidate translation, concept/word relations, explanation and provenance stored separately.
- [ ] Qwen may propose translations/explanations, but BRAIN-OS stores provenance and confidence, checks consistency against learned knowledge and marks unverified content.
- [ ] Test paraphrase, related-word reuse and a new verse without hardcoding verse-specific answers.
- [ ] Keep provider-free tests separate from explicitly configured live-provider tests.

Exit: demonstrate what the system learned, what it reused, what it inferred, and what it could not verify. Do not claim independent language understanding merely because Qwen returned a fluent answer.

### Sprint 4 — Resource and robustness gates
- [ ] Benchmark on a normal CPU-only home machine: wall time, peak RAM, database size, model size and energy proxy where available.
- [ ] Test long-run memory growth, restart, corrupted/incomplete observations and conflicting evidence.
- [ ] Compare the compact model against an optional LLM-assisted path, with the LLM excluded from the core learning loop.

Exit: reproducible quality/resource trade-off and a stable local run.

## 7. Definition of an AGI-relevant breakthrough

Do not label any single benchmark “AGI”. A meaningful milestone requires the same compact system to:
1. learn latent structure from raw experience without being handed the answer representation;
2. predict consequences of unfamiliar actions;
3. choose experiments that improve knowledge under a fixed budget;
4. recognise uncertainty and abstain when evidence is insufficient;
5. retain and selectively update knowledge after environmental change;
6. transfer knowledge to a different task/domain without task-specific hardcoding;
7. explain its conclusions with traceable evidence;
8. do all of the above in the stated home-machine resource envelope.

The next breakthrough target is therefore **integrated representation learning + predictive world modelling + transfer under controlled distribution shift**, not another stand-alone neuron experiment.

## 8. Repository and merge policy

- Preserve all historical branches, failed runs, source, plans and artifacts.
- Keep main unchanged until the user explicitly approves a merge.
- Keep PRs draft until their exact-head CI, evidence and limitations have been reviewed.
- Do not silently combine stacked experimental branches or claim a branch is integrated merely because it exists.
- This roadmap is a research plan, not a claim that the listed future modules are implemented.
