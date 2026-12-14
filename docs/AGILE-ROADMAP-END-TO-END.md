# BRAIN-OS Agile Roadmap — End-to-End First

Status: active delivery plan, updated 2026-12-13. Sprint 0 is complete: PR #134 was merged to main at dbfe9019b064be7f3d26e0fe8cc183470c5b1054; fresh BRAIN-OS CI and E2E research validation both passed. Sprint 1 first implementation is on branch sprint-1/integrated-learning-loop; exact-head BRAIN-OS CI #49082978151 and E2E Research Validation #49082978164 passed. The measured result and remaining Sprint 1 gaps are recorded in brain-os-v1/sprint1/SPRINT-1-IMPLEMENTATION.md. The earlier PR #132 references below are historical experiment records, not current integration status.
Current integration point: sprint-1/integrated-learning-loop.
Baseline: E2E-4 through E2E-10.3 are retained as the stable research baseline. E2E-10 v0.1 and E2E-10.2 remain frozen historical evidence; do not rewrite or duplicate them.

## Delivery principle

Prefer one working end-to-end cognitive loop over many disconnected demonstrations. Reuse stable E2E-10 mechanisms and tests; add only the missing E2E-10.3 capabilities. Keep experiments isolated, reproducible, low-resource, and runnable locally on a normal home machine. Preserve failed runs and negative findings. No merge to the parent branch or main without explicit approval.

## Sprint 0 — Historical E2E-10.3 experimental closeout (completed by PR #134)

### Existing evidence / completed
- E2E-10 v0.1 and E2E-10.2 benchmark, learner, synthetic worlds, intervention API, SQLite restart test, held-out evaluation and evidence remain the baseline.
- PR #132 fixes the isotonic PAVA test expectation, raw-probability ECE/Brier calculation, log-loss boundary clipping, and tied-confidence pooling.
- Exact-head GitHub Actions run #49077614316 for commit `a2778cf11a450ded1bb80d0ee2b73d54698125b2` passed all 24 unit/integration tests, the existing benchmark, E2E-10.2 held-out validation, the E2E-10.3 runner and evidence retention.

### Workstream A — Calibration (implemented; pilot evidence gate passed)
- The baseline-only stratum had no errors, so a predeclared high-noise stress stratum (120 interventions, noise scale 5) was added alongside the unchanged baseline stratum (600 interventions, noise scale 1). Both use disjoint calibration/final seeds.
- Calibration set: 1,180 correct / 20 incorrect. Final set: 1,182 correct / 18 incorrect. Raw-to-calibrated Brier: 0.196341 → 0.014666; paired bootstrap 95% delta interval [-0.200729, -0.163184].
- The calibration claim is limited to this declared synthetic difficulty mixture; do not generalize to real-world calibration.
- Use calibration seeds 2001–2200 and untouched final evaluation seeds 3001–3200.
- Fit isotonic calibration only on calibration outcomes; preserve raw confidence.
- Evaluate raw and calibrated predictions on identical final cases using ECE, Brier score, log loss, reliability bins, class balance, Wilson accuracy intervals and paired uncertainty for Brier-score change.
- Do not claim success unless the predeclared proper-score gate passes. Retain a negative result if calibration worsens or is unstable.

### Workstream B — MNAR missing-outcome robustness (implemented; pilot sensitivity gate passed)
- All six world/condition cells report arm-specific observation rates and complete-case bias. Under the predeclared ±0.5 pattern-mixture range, 100% of pilot conclusions remained stable; the abstention-on-sign-change unit test also passes.
- Keep the existing MCAR and value-dependent missingness worlds as comparators.
- Report observation rates by intervention arm, world and condition.
- Quantify complete-case effect-estimate bias against simulator truth in evaluator-only output.
- Add a predeclared pattern-mixture sensitivity range for unobserved outcomes. If the causal conclusion changes inside that range, return sensitivity-dependent / undetermined.
- Keep missing outcomes, latent variables, simulator truth and missingness equations out of learner inputs. MCAR is the negative control.

### Workstream C — Bounded Bayesian information-gain selection (implemented; expanded 200-seed pilot passed)
- Replace the existing adaptive sample-balancing heuristic as the E2E-10.3 target; do not rename it Bayesian.
- Define and document the finite three-world hypothesis family and likelihood/noise assumptions.
- Maintain a posterior using learner-visible observations only. Calculate expected posterior entropy reduction for candidate interventions, including missing-outcome probability.
- Compare with seeded random selection using identical candidate sets, 600 interventions per case, 200 paired seed clusters (4001–4200) and common random numbers where valid.
- Expanded result: 1,200 cases per policy; mean absolute effect error 0.029482 random vs 0.028988 Bayesian. Paired random-minus-Bayesian difference +0.000494; 95% t interval [+0.000182, +0.000807]. This is a small advantage within the supplied finite family, not a general active-learning claim.
- Report posterior classification, effect error, coverage, calibration, paired differences and uncertainty. No assumed policy superiority.

### Sprint 0 exit gate
- Unit and integration tests pass.
- Calibration/final seeds are deterministic, disjoint and tested.
- No held-out leakage or oracle leakage.
- MNAR sensitivity and abstention tests pass.
- Bayesian and random policies use exactly equal budgets.
- Exact-head CI and evidence artifact pass, including the dedicated E2E-10.3 runner. Machine-readable evidence JSON is required.
- Calibration set has both correct and incorrect labels and demonstrates held-out proper-score improvement with paired uncertainty.
- E2E-10.2 evidence is unchanged.
- All current E2E-10.3 pilot gates and exact-head CI pass. Keep PR #132 draft and do not merge until the user explicitly approves after reviewing the retained results.

## Sprint 1 — One integrated, continuously learning cognitive system

Build one end-to-end loop in a single multi-variable environment:

**Observe → Represent → Remember → Predict → Experiment → Act → Evaluate → Learn.**

Deliverables:
1. A compact internal representation learned from raw observations rather than supplied labels or a task-specific feature map.
2. Persistent episodic and semantic memory using the existing SQLite persistence foundation; avoid introducing a second storage architecture without evidence.
3. A predictive world model that predicts outcomes and tracks uncertainty.
4. An action/intervention selector that uses prediction, uncertainty and bounded resource budgets.
5. A learning update from prediction error and observed outcomes.
6. A complete run trace showing observation, representation, memory write/read, prediction, action, outcome, and update.
7. Restart test: close the process, reload persisted state, continue the same task and demonstrate measurable retained learning against a fresh-state control.

Acceptance: the integrated loop works without manually stitching separate demos; held-out episodes are not used for learning; persistence is demonstrated by restart; results include baseline comparisons and uncertainty. Do not call this AGI.

## Sprint 1.1 — Episodic memory informs prediction and planning (partial; validated on synthetic data)

- Implemented distance-weighted residual correction from retrieved episodic transitions; candidate action scoring uses the memory-aware predictor.
- Default retrieval gate is conservative and abstains outside close support.
- Exact-head CI #49084012713 and E2E Research Validation #49084012697 passed; seven Sprint 1 tests and all eight historical E2E experiment suites passed.
- Held-out result: model-only MAE 0.037276. Wide memory retrieval worsened it to 0.050091; medium retrieval to 0.042366. Tight default gate retrieved no held-out cases and preserved model-only error.
- Two new goal targets were evaluated across 40 episodes. Memory and model-only policies made identical decisions; memory has not yet shown a transfer advantage.
- This is new-goal transfer within the same dynamics, not changed-dynamics transfer. See `brain-os-v1/sprint1/SPRINT-1-IMPLEMENTATION.md` for full metrics and limitations.

### Sprint 1.1 exit work still open
- Improve similarity/retrieval and residual estimation; require non-inferiority on held-out predictions before widening the memory gate.
- Show a memory-driven action change with better outcomes than model-only and equal-budget random policies.
- Test changed dynamics and surface variables; integrate E004.1P semantic knowledge without a second semantic store.
- Continue to keep this PR draft until the user reviews and explicitly approves any merge.

## Sprint 2 — Generalisation and transfer
- Test the learned representation and predictive model on a new environment with changed surface variables and dynamics.
- Measure zero-shot transfer, adaptation sample efficiency, forgetting and uncertainty-based abstention.
- Preserve the original environment as a regression benchmark.
- Distinguish genuine transfer from memorised task IDs or supplied labels.

## Sprint 3 — Language as learned experience
- Add language as an input/output modality to the same cognitive system, not a separate translation engine.
- Use the existing local Qwen setup only as an optional language interface/teacher where needed; progressively store reusable learned word/concept relationships in BRAIN-OS SQLite memory.
- First end-to-end task: Tamil Thirukkural input → learned concept/relationship retrieval → English rendering and explanation, with provenance and uncertainty.
- Compare cold-start vs progressively learned performance. Keep the cognitive memory and learning loop central.

## Sprint 4 — Home-machine efficiency
- Measure CPU, RAM, storage, latency, throughput and energy proxy per learning episode.
- Profile before optimising; use small local datasets and bounded replay/memory.
- Target normal home hardware; no dependency on large datacentres or a large pretrained LLM as the core reasoning engine.

## Explicit non-goals / guardrails
- Do not restart BRAIN-OS or replace the current stable E2E-10 baseline.
- Do not duplicate existing causal learner, three-world simulator, intervention API, SQLite restart, seed audit, abstention, held-out evaluation or reporting. Extend/reuse them.
- Do not claim open-world discovery, human-level intelligence, AGI, or real-world causal validity from bounded synthetic experiments.
- Do not merge the Sprint 1 feature branch without exact-head CI, evidence review and explicit user approval.
- Keep Sprint 1 changes isolated until the end-to-end loop and restart evidence are reviewed.


## Sprint 1.1.1 — Reliability-aware retrieval (in progress)
- Existing episodic SQLite store and memory-informed action path are retained.
- Implemented local residual-dispersion and effective-support reliability shrinkage; contradictory memories should exert less influence than mutually consistent memories.
- Added a regression test for consistency-sensitive reliability; all Sprint 1 integration tests passed.
- Exact-head BRAIN-OS CI #49085848091 and E2E Research Validation #49085848093 passed.
- On the 100-transition held-out diagnostic (seed 9001), model-only MAE was 0.037276; reliability-aware memory MAE was 0.049790 (wide gate) and 0.049468 (medium gate). Tight gates abstained on all cases. Neither memory setting beat model-only.
- Memory and model-only policies remained identical on all 40 paired new-goal episodes. The benefit gate remains failed; this is a useful negative result, not a performance improvement.
- Disjoint calibration, frozen validation and untouched tests are now implemented and passed exact-head CI/E2E.
- Final same-dynamics test: memory reduced prediction MAE from 0.081450 to 0.043700, but changed 107/700 policy actions and lost to model-only on all 20 paired episodes (mean paired outcome delta -0.005956; 95% interval [-0.008390, -0.003523]).
- Changed dynamics: prediction MAE improved 4.9%, but memory-assisted policy lost to model-only on all 8 episodes where its action sequence differed (4 additional ties).
- Alternate sensor mapping: prediction MAE worsened 2.9%; memory-assisted policy beat model-only on 2/12 episodes and lost on 9/12.
- Therefore memory helps held-out prediction on the base distribution, but has not improved planning and is not robust to transfer. The next increment is action-level memory utility gating with a fresh calibration/validation/test split.
- CPU/RAM, query cost and latency profiling remain open.
- Do not retune on final test seeds. Do not mark the performance gate complete or merge without further evidence and explicit user approval.


## Sprint 1.1.2 — Action-level memory utility gating (under validation)
- Added an independent controller gate that evaluates memory-proposed actions using regret under the base dynamics model relative to the model-only action.
- Threshold selection uses fresh calibration seeds, a disjoint validation split, and a frozen threshold before untouched paired tests.
- Runner compares gated memory, ungated memory, model-only and equal-budget random; it also runs changed-dynamics and alternate-sensor stress splits.
- This is a conservative action-safety/utility proxy, not yet a learned causal value function. The performance gate remains open until exact-head results show gated memory beats both model-only and random on untouched same-dynamics outcomes.
- Preserve Sprint 1.1.1 negative-control evidence. Exact-head CI and E2E validation are required; PR #135 remains draft/unmerged pending explicit approval.


### Sprint 1.1.2 evidence update
- Exact-head BRAIN-OS CI #49088218276 passed, including Sprint 1 integration tests and full runner evidence.
- The frozen action-regret threshold was 0. Same-dynamics gated memory equalled model-only (1.861250 mean goal improvement) and exceeded random (1.468666), but it rejected all 88 proposed memory action changes. Ungated memory was worse than model-only (1.847991 vs 1.861250; paired delta -0.013259, 95% interval [-0.017520, -0.008998]).
- Changed-dynamics and alternate-sensor tests also selected the model-only fallback; ungated memory underperformed model-only on both.
- Conclusion: the gate prevented harmful memory actions through complete abstention; it did not demonstrate useful memory-driven planning. Performance gate remains failed. The next research increment should learn a separate action-utility estimator from observed outcomes.
- E2E Research Validation is still required on the final documentation head. PR #135 remains draft/unmerged.
