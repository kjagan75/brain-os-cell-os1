# BRAIN-OS Agile Roadmap — End-to-End First

Status: active delivery plan, updated 2026-12-13. Exact-head CI now includes all three E2E-10.3 experiment modules.
Current integration point: PR #132, branch `brain-os-e2e-10-3-calibration-missingness`.
Baseline: E2E-10 v0.1 and E2E-10.2 are frozen historical evidence. Do not rewrite or duplicate them.

## Delivery principle

Prefer one working end-to-end cognitive loop over many disconnected demonstrations. Reuse stable E2E-10 mechanisms and tests; add only the missing E2E-10.3 capabilities. Keep experiments isolated, reproducible, low-resource, and runnable locally on a normal home machine. Preserve failed runs and negative findings. No merge to the parent branch or main without explicit approval.

## Sprint 0 — Close E2E-10.3 experimental gaps

### Existing evidence / completed
- E2E-10 v0.1 and E2E-10.2 benchmark, learner, synthetic worlds, intervention API, SQLite restart test, held-out evaluation and evidence remain the baseline.
- PR #132 fixes the isotonic PAVA test expectation, raw-probability ECE/Brier calculation, log-loss boundary clipping, and tied-confidence pooling.
- Exact-head GitHub Actions run #29 for commit `078c6a8ba184ab7e96377c5862c724e56b8161ef` passed the existing unit/integration, benchmark, held-out validation and evidence-retention workflow. This is branch CI success, not completion of the new E2E-10.3 statistical gates.

### Workstream A — Calibration (implementation staged; evidence gate not passed)
- The first calibration/final split produced only correct predictions in both sets (600/600 each). The resulting one-class isotonic mapping is degenerate and cannot establish probability calibration. A test now blocks this false-positive claim. Add a predeclared difficulty-stratified stress slice with independent calibration/final seeds before accepting this workstream.
- Use calibration seeds 2001–2200 and untouched final evaluation seeds 3001–3200.
- Fit isotonic calibration only on calibration outcomes; preserve raw confidence.
- Evaluate raw and calibrated predictions on identical final cases using ECE, Brier score, log loss, reliability bins, class balance, Wilson accuracy intervals and paired uncertainty for Brier-score change.
- Do not claim success unless the predeclared proper-score gate passes. Retain a negative result if calibration worsens or is unstable.

### Workstream B — MNAR missing-outcome robustness (implementation and pilot report staged)
- Keep the existing MCAR and value-dependent missingness worlds as comparators.
- Report observation rates by intervention arm, world and condition.
- Quantify complete-case effect-estimate bias against simulator truth in evaluator-only output.
- Add a predeclared pattern-mixture sensitivity range for unobserved outcomes. If the causal conclusion changes inside that range, return sensitivity-dependent / undetermined.
- Keep missing outcomes, latent variables, simulator truth and missingness equations out of learner inputs. MCAR is the negative control.

### Remaining workstream C — Bounded Bayesian information-gain selection
- Replace the existing adaptive sample-balancing heuristic as the E2E-10.3 target; do not rename it Bayesian.
- Define and document the finite three-world hypothesis family and likelihood/noise assumptions.
- Maintain a posterior using learner-visible observations only. Calculate expected posterior entropy reduction for candidate interventions, including missing-outcome probability.
- Compare with seeded random selection using identical candidate sets, intervention counts, paired seeds and common random numbers where valid.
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
- PR #132 remains draft until all gates and evidence review are complete.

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
- Do not merge PR #132, PR #133, parent PRs, or change main without explicit approval.
- Keep PR #133 documentation-only and stacked on PR #132; reconcile it after the roadmap is committed.
