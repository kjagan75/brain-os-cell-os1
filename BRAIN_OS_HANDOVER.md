# Current continuation status — 2026-12-09 (E005.3.12 design / BRAIN-OS v0.1 priority)

The immediate product priority is now the lightweight BRAIN-OS v0.1 end-to-end vertical slice. The canonical master plan and roadmap were updated on draft PR #71 (stacked on PR #70). PR #71 is documentation-only, open and unmerged.

- **E005.3.12 design proposal:** `e005/bench/E005.3.12-SCENARIO-AND-GATE-DESIGN.md` on branch `e005-3.12-scenario-gate-redesign`. It separates near-boundary sustained shift, near-boundary shift with recovery, and intermittent bursts; scores premature reversals and recovery; proposes a +1-observation moderate-shift latency non-inferiority margin; and requires raw observations plus independent gate recomputation.
- The E005.3.12 design is not frozen or execution-authorized. No fresh seed range is selected/reserved. Do not run a benchmark, tune detectors, access held-out data or merge without the required explicit approvals.
- E005.3.10 artifact and seeds 59000–59019 remain immutable and permanently closed. E005.3.11 found the candidate is not ready for integration. Keep the candidate isolated; the prior confirmed detector is the safe fallback for a prototype behind a stable interface.
- Draft PR #70 records the independent audit; PR #69 contains the one-shot benchmark implementation. Both remain open/unmerged. PR #71 records the new v0.1 strategy and remains open/unmerged.
- **Next action:** obtain user review of the E005.3.12 scenario contracts, reversal/recovery gates and +1-observation latency margin. Once approved, implement the corrected generator/independent validator, audit a fresh development-only range, and request approval before a one-shot evaluation.
- **BRAIN-OS v0.1 workstream:** V0.1-1 goal/task contract; V0.1-2 cognitive cycle; V0.1-3 learning/memory; V0.1-4 bounded execution; V0.1-5 evaluation/recovery; V0.1-6 integrated demonstration. First demonstration is a purpose-built Node.js booking-workflow sample, CPU-first, with an inspectable trace, restart-persistent evidence-backed knowledge, sandboxed action and honest uncertainty/resource reporting.
- Preserve E001–E008 numbering, the shared model-independent core, optional LLM interface, three-workflow CI policy and all held-out restrictions.

---

# Current continuation status — 2026-12-09

The repository's authoritative current milestone is E005.3.11. The historical handover below is retained; use the current execution status in `docs/EXPERIMENT_ROADMAP.md` for the latest plan.

- E005.3.10 run [48407400203](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48407400203) succeeded: 140 paired episodes, 420 detector runs, seeds 59000–59019, all eight configured gates passed. Artifact ID: 16336243801. This seed range is consumed and must never be rerun or reused.
- E005.3.11 independent audit is recorded in [PR #70](https://github.com/kjagan75/brain-os-cell-os1/pull/70), stacked on [PR #69](https://github.com/kjagan75/brain-os-cell-os1/pull/69). Both PRs are draft/open/unmerged.
- Audit recomputed the eight gate counts and paired delay summaries from episode-level signals. It found the near-boundary scenario is not sustained: high residual bursts occur only at indices 16–19 and 24–27, followed by low residuals through index 59. Candidate emits an increase then a decrease in all 20 episodes; the decrease may be valid recovery detection, but the gate does not score it.
- Candidate moderate-shift mean detection delay is 9 observations versus 5 for the prior confirmed detector. Return-to-baseline increase/decrease detection is 7 versus 11 observations (candidate faster). Zero-width paired intervals reflect constant differences across these deterministic seeds and are descriptive only.
- Integration is blocked. No merge, held-out access, new benchmark, or new seed range is authorized.
- Proposed next step E005.3.12: correct scenario semantics, score recovery/reversal behaviour, add a moderate-shift latency/non-inferiority criterion, and strengthen independent validation. Prepare a new development range only after design review and explicit user approval.

---

# BRAIN-OS / CELL-OS — Continuity Handover

Last maintained: 2026-12-06

## Purpose
This file is the restart point for a new ChatGPT conversation or a human reviewer. The GitHub repository is the source of truth for code, workflow history and evidence.

## Active experiment
- **Current status:** E004.1G — Neo4j graph architecture technical feasibility COMPLETE; backend-selection decision INCONCLUSIVE.
- **Repository:** https://github.com/kjagan75/brain-os-cell-os1
- **Branch:** `e004-1g-neo4j-graph-architecture`.
- **Base:** E004.1P SQLite candidate branch head `9e612f173e32c52021108281e28506b6808cc352`.
- **Reviewed source commit:** `b25f60aa6a417df22cc6ccfc618d253dd5e30d3e`; later documentation-only commits record the results.
- **Workflow:** https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47627437132 — completed/success.
- **Evidence artifact:** `15978387195`, retained to 2027-03-06.
- **Results:** Neo4j functional tests passed; exact 1k/3k and 10k/30k node/relationship counts verified. SQLite was faster in this first benchmark, but transaction batching and query topology were not equivalent. See `e0041g/E0041G_RESULTS.md`.
- **Next decision:** User approval required before a follow-up fair-comparison benchmark or E004.2.
- **No merge to main.**

## Rules for continuing
1. Fetch the latest branch files and GitHub Actions runs; do not rely on stale run IDs or assumptions in this handover.
2. Identify the latest source-test run and matching evidence-pipeline run by commit SHA.
3. If running, report what is still in progress; do not launch duplicate runs.
4. If failed, inspect the failed job logs and propose the smallest safe correction with exact file/step details.
5. Preserve prior experiment evidence as immutable. Keep source commit, configuration, raw benchmark and report.
6. Stop after three unsuccessful repair attempts or whenever a scientific/design decision is needed. Report the blocker instead of guessing.
7. Do not start E004.2 or any later stage without explicit user approval.
8. Do not merge any experiment branch to `main` unless the user explicitly requests it.

## E003.1 experiment design\n- Five actions with independently generated and shuffled hidden reward means per seed.\n- Learner receives only an observation function; hidden mapping remains inside evaluator.\n- 120 training observations; 20 held-out observations per action; 50 paired seeds (18029–18078).\n- Controls: constant prior predictor (0.5), random action selection, fixed action-0 scripted lookup.\n- Primary metric: held-out prediction MSE. Acceptance: at least 10% relative MSE improvement and paired 95% normal-approximation CI upper bound below zero.\n- Log each knowledge gap, hypotheses, experiment, prediction, observation and belief update.\n\n## E002.18 benchmark design
- 100 independent cells; 360 decision epochs.
- Five policies: random, fixed exploration, UCB, selective acquisition, selective acquisition without opportunity cost.
- Three environments: stationary, context shift, high noise.
- 25 paired seeds per policy/environment.
- Review mean reward, mean regret, acquisition rate and paired reward delta versus UCB.
- Check reproducibility, expected comparisons, anomalies and whether selective acquisition actually improves outcomes. Do not assume it wins.

## Automation and monitoring
- `.github/workflows/experiment-pipeline.yml`: runs the E002.18 tests and benchmark after the matching source workflow succeeds; validates the 3 × 5 × 25 evidence structure and uploads a 90-day artifact.
- `.github/workflows/hourly-experiment-monitor.yml`: read-only hourly GitHub Actions monitor. It reports the latest source-test and evidence-pipeline status and a recommended next action in the GitHub Actions Job Summary. It does not edit code, commit, rerun jobs, change thresholds or start E003.
- `docs/PIPELINE.md`: operating guide.
- `docs/EXPERIMENT_ROADMAP.md`: E003–E008 roadmap and acceptance criteria.
- A separate ChatGPT morning briefing is scheduled for 8:00 AM Europe/Dublin; it reviews GitHub status and E002.18 evidence. ChatGPT scheduled tasks do not run hourly and cannot be relied on to create a replacement conversation automatically.

## Rules for continuing
1. Fetch the latest `main` branch files and GitHub Actions runs; do not rely on stale run IDs or assumptions in this handover.
2. Identify the latest source-test run and matching evidence-pipeline run by commit SHA.
3. If running, report what is still in progress; do not launch duplicate runs.
4. If failed, inspect the failed job logs and propose the smallest safe correction with exact file/step details.
5. E003.1–E003.5 and E004.1 are accepted. Do not start E004.2, change thresholds or alter scientific criteria without explicit user approval.
6. Stop after three unsuccessful repair attempts or whenever a scientific/design decision is needed.
7. Keep prior experiment evidence immutable. Preserve commit SHA, configuration, seeds, raw benchmark and report.
8. Do not claim completion from green CI alone. Scientific acceptance requires review of measured results against the pre-registered criteria.

## Next action
E003.5 and E004.1 have been reviewed and accepted against their pre-registered criteria. Await explicit user approval before starting E004.2. Do not merge any experiment branch to `main` unless the user explicitly requests it.


## Current stage — E003.2
- **Branch:** e003-2-hypothesis-driven-experiments
- **Parent:** E003.1 accepted commit dc6b30b4cc011279ac8087c1034c17087f28ebc8
- **Design:** competing hypotheses y=x and y=-x; choose x∈{-1,0,1} maximizing predicted disagreement; one noisy observation updates hypothesis scores.
- **Controls:** random experiment selection and fixed uninformative x=0.
- **Benchmark:** 200 paired seeds; acceptance requires ≥10 percentage-point accuracy gain over random and paired 95% CI lower bound >0.
- **Resource reporting:** benchmark wall time, Node RSS and heap usage; these measurements are only for E003.2, not the later software migration workload.
- **Do not merge to main. Do not start E003.3 without user approval and E003.2 evidence review.**


## E003.2 acceptance record
- **Status:** COMPLETE AND ACCEPTED on branch e003-2-hypothesis-driven-experiments; final source commit at acceptance: 2074500db440a4a5e5a6b679d4721b47c78230c9.
- **Workflow:** https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47589413020 — completed/success.
- **Evidence artifact:** 15961318492 (retained to 2027-03-06).
- **Results:** 200 paired seeds, balanced 100/100 hidden hypotheses; discriminating strategy 100.00%, random control 83.50%, fixed x=0 control 50.00%; paired gain 16.50 percentage points, 95% CI [11.36%, 21.64%].
- **Resource sample:** benchmark 3.78 ms, peak Node RSS 45.69 MiB, heap 4.11 MiB. These numbers describe only the tiny synthetic benchmark, not the software migration task or local-machine requirements.
- **Next candidate:** E003.3 should test experiment selection when hypotheses are incomplete/misspecified and evidence is noisy or contradictory. Do not start it without explicit user approval.
- **No merge to main.**


## E003.3 acceptance record
- **Status:** COMPLETE AND ACCEPTED on branch e003-3-hypothesis-revision.
- **Workflow:** https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47590017357 — completed/success.
- **Evidence artifact:** 15961943318 (retained to 2027-03-06).
- **Results:** 200 balanced episodes; revised agent accuracy 100.00%, closed-set control 50.00%; paired gain 50.00 percentage points; 95% CI [43.07%, 56.93%]. Revision triggered in 50% of episodes.
- **Tests:** 7 passed. Benchmark: 3.87 ms, peak Node RSS 42.05 MiB, heap 4.26 MiB.
- **Limitations:** Bounded predeclared candidate grammar; not open-ended theory invention.
- **No merge to main. Do not start E003.4 without explicit user approval.**


## E003.4 — Learning from repeated experiments
- **Branch:** `e003-4-repeated-learning`
- **Base:** accepted E003.3 branch head `1c842f67be1c958f273e54c0760d0586018dadf4`
- **Purpose:** test evidence accumulation over noisy repeated observations and revision after an unannounced environment shift.
- **Design:** four supplied hypotheses, 200 seeds per condition, 200 observations per episode, noise standard deviation 2.5, exponential error decay 0.90; stationary and shifted conditions.
- **Controls:** uniform no-memory predictor and cumulative no-forgetting learner.
- **Acceptance:** ≥80% model identification after 20 observations; ≥25 percentage-point gain over one-observation or no-forgetting controls as appropriate; paired 95% CIs above zero; ≥20% held-out MSE improvement over no-memory; all tests/evidence pass.
- **Latest reviewed benchmark run before final test-only commit:** #47590971829, artifact 15962711950. Results: stationary accuracy 40% after one observation and 89% after 20; post-shift accuracy 84.5% after 20 new observations versus 0% for no-forgetting; held-out MSE 0.20 stationary and 0.2375 shifted. All pre-registered benchmark criteria passed.
- **Current validation:** test-only commit `71007b13fcbf2b7e69850be36081d6c1d335d340` adds explicit noisy accumulation and post-shift revision tests; workflow #47591058494 was running at handover update time. Re-inspect this run and its artifact before marking E003.4 accepted.
- **No merge to main. Do not start E003.5 without explicit user approval after E003.4 acceptance review.**


### E003.4 acceptance record
- **Status:** COMPLETE AND ACCEPTED on branch `e003-4-repeated-learning`.
- **Accepted source commit:** `e3304f186948996318ca3dfcfd49216f0d17bf2c`.
- **Workflow:** https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47591131251 — completed/success; six tests passed.
- **Evidence artifact:** 15962219384 (retained to 2027-03-06).
- **Results:** 200 seeds per condition. Stationary identification accuracy 40.00% after one observation and 89.00% after 20; paired gain 49.00pp, 95% CI [41.28%, 56.72%]. Post-shift accuracy after 20 new observations 84.50%, versus 0.00% for no-forgetting; paired gain 84.50pp, 95% CI [79.48%, 89.52%]. Held-out MSE: 0.20000 stationary and 0.23750 shifted.
- **Resources:** benchmark runtime 154.17 ms; peak Node RSS 82.18 MiB; heap 21.46 MiB. These are synthetic benchmark measurements only.
- **Limitations:** fixed, supplied model family; no durable cross-process memory or open-ended discovery demonstrated.
- **No merge to main. E003.5 is proposed, not started; wait for explicit user approval.**


## E003.5 acceptance record
- **Status:** COMPLETE AND ACCEPTED on branch `e003-5-independent-validation`.
- **Source commit:** `a5df826d829add29732ac67cc68a58ca64d68a08`.
- **Workflow:** https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47591684288 — completed/success; six tests passed.
- **Evidence artifact:** 15963340672 (retained to 2027-03-06).
- **Design:** eight supplied candidate relationships; agent initially activates two; expands after two consecutive prediction errors above 1.5; disagreement-based experiment selection with input-coverage adjustment; noise standard deviation 0.8; 400 deterministic seeds per condition; hidden shift after observation 60.
- **Results:** stationary accuracy 25.00% after one observation and 96.25% after 20; paired gain 71.25 percentage points, 95% CI [66.81%, 75.69%]. Expansion rate 82.50%. Post-shift accuracy after 20 new observations 99.25%, versus 0.00% for no-forgetting; paired gain CI [98.40%, 100.10%]. Final held-out MSE 0.00625 stationary and 0.01250 shifted.
- **Resources:** runtime 603.93 ms; peak Node RSS 88.48 MiB; heap 23.21 MiB. Synthetic benchmark only.
- **Limitations:** bounded, supplied candidate grammar; held-out hidden configurations only. No claim of open-ended theory invention, persistent cross-process memory, general intelligence or real-world migration capability.
- **No merge to main. E004 is not started; wait for explicit user approval.**


## E004.1 acceptance record
- **Status:** COMPLETE AND ACCEPTED on branch `e004-1-persistent-knowledge-store`.
- **Source commit:** `2042a5f7521f421007237115ad903c0d70c3daab`.
- **Workflow:** #47592239226 — completed/success; seven tests passed.
- **Evidence artifact:** 15963396452 (retained to 2027-03-06).
- **Results:** 100/100 records persisted and restored exactly; revision 100. Write and persist 109.24 ms; reload and verify 1.15 ms; total benchmark 110.90 ms; peak Node RSS 45.30 MiB; heap 4.60 MiB.
- **Validation:** restart persistence, monotonic revisions, duplicate and invalid input rejection, checksum tamper detection, fail-closed invalid JSON/schema, defensive read copies, deterministic ordering and 25 concurrent writes with no lost records.
- **Limitations:** local single-process JSON snapshot; no multi-process locking, distributed replication, semantic retrieval, classification or provenance yet.
- **No merge to main. E004.2 requires explicit user approval.**
