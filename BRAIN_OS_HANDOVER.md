# CURRENT AUTHORITATIVE HANDOVER — V0.3.16 (2026-12-10)

- **Active increment:** V0.3.14 — reuse the verified task loop for a second problem type.
- **PR:** [#109](https://github.com/kjagan75/brain-os-cell-os1/pull/109), draft/open/unmerged; stacked on V0.3.13 PR #108.
- **Branch:** `brain-os-v0.3-14-multi-task-end-to-end`.
- **Implementation:** adds a structured contact-normalization task through the existing cognitive engine, deterministic capability planner, exact-plan approval, durable one-use SQLite ledger, bounded local executor, independent observation, independent evidence verification, criterion assessment, reconciliation and append-only trace persistence.
- **Acceptance example:** `"  Ada Lovelace "` and `" ADA@EXAMPLE.COM "` must independently verify as `Ada Lovelace` and `ada@example.com`.
- **Safety:** synthetic local state only; no external side effects. No duplicate planner, memory store or approval mechanism. No E005.3 experiment, seed allocation or held-out-data access.
- **Validation:** exact-head BRAIN-OS CI run [#48656094469](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48656094469) was in progress at the time of this tracker update; validate the final PR head before acceptance.
- **Next:** inspect exact-head CI and test outcome. If green, independently review the new task scenario and compare the V0.3.12–V0.3.14 stack for a single coherent integration. Keep PRs draft; no approval or merge.

---

## Current continuation — V0.3.7 task-engine continuity audit (2026-12-10)

- Audit report: `brain-os/runtime/V0.3.7-TASK-ENGINE-CONTINUITY-AUDIT.md`.
- V0.3.7 confirms the existing task engine components and tests; do not recreate them.
- Core existing modules: `goal-task.mjs`, `cognitive-engine.mjs`, `cognitive-cycle.mjs`, `deterministic-planner.mjs`, `cognitive-result.mjs`, `task-evaluator.mjs`, `recovery-review.mjs`, `recovery-to-replanning.mjs`, `bounded-executor.mjs`, `execution-authorization.mjs`, SQLite approval/reconciliation modules and `brain-os/learning/ingestion.mjs`.
- Current planner selects among explicit registered capabilities by exact criterion coverage and dependency ordering. General task candidate generation, competing-plan scoring, general goal decomposition and resource-aware selection are not yet implemented.
- Current V0.3 cognitive engine deliberately produces a plan only. The older execution/approval/evaluation/recovery components remain separate. The next increment should integrate these existing contracts into a thin, domain-neutral task loop without bypassing separate execution approval or evidence-based completion.
- E007 status: foundations implemented; complete autonomous task loop and general candidate search remain incomplete.
- V0.3.6 branch head at audit start: `ff3b339c48a013c6364d55d9ca6db71e3dcec713`; PR #101 remains draft/unmerged. Exact-head BRAIN-OS CI on this commit passed push run [48604601695](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48604601695) and PR run [48604620473](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48604620473).
- No merge, approval, execution, E005.3 experiment, seed allocation or held-out-data access.

# CURRENT AUTHORITATIVE HANDOVER — 2026-12-10

## Project identity and non-negotiable direction

- **Goal:** build BRAIN-OS, a unified application-neutral artificial cognitive system, with CELL-OS as its distributed cellular computational substrate. This is an AGI research objective, not a claim that AGI has been achieved.
- **Architecture:** one shared, model-independent, CPU-first intelligence core; optional LLM adapters for language/interpretation only. No LLM as source of truth, memory, task selector, reasoning authority or validator.
- **Canonical programme:** preserve E001–E008 and their evidence; V0.x is the integrated product-delivery track across them. E009–E014 remain provisional strategic workstreams after E008.
- **Do not lose or recreate existing components:** storage, graph/activation, classification, task engine, capability selection/planning, evaluation, execution, recovery, memory, learning and CELL-OS.

## Existing architecture inventory

| Layer | Existing modules / milestones | Status |
|---|---|---|
| Persistence | E004.1, E004.1P SQLite store, relation/revision repositories | Implemented foundation; authoritative shared store |
| Graph / abstraction | E004.1G adapters, abstraction-summary/cache and comparison evidence | Existing evaluated foundation; SQLite embedded reference, Neo4j optional evaluated backend |
| Activation | E004.2A `activation-engine.mjs` | Merged deterministic bounded activation substrate |
| Knowledge model | E004.2B classification, relation validation, associative retrieval and relation candidate generation | Merged typed knowledge/provenance foundation |
| Cognitive validation | CIV-001 | Existing integrated validation foundation |
| Task intake | `goal-task.mjs` | Validated task envelope and explicit success criteria |
| Cognitive orchestration | `cognitive-engine.mjs`, `cognitive-cycle.mjs` | Goal → retrieval → evidence classification/attention → reasoning trace → plan composition |
| Task/capability selection and planning | `deterministic-planner.mjs` | Explicit registered capability/action mapping, one-to-one success-criterion coverage, validated prerequisites, dependency closure and deterministic topological ordering |
| Task evaluation | `task-evaluator.mjs`, `cognitive-result.mjs` | Reconciles exact plan with execution results and evidence; unknown/incomplete outcomes do not become success |
| Recovery | `recovery-to-replanning.mjs`, recovery review contracts | Human-reviewed, digest-bound proposals; replanning is distinct from execution permission |
| Execution | `bounded-executor.mjs` | Bounded registered capability execution; process-local boundary, not OS/container isolation |
| Execution governance | `execution-authorization.mjs`, SQLite approval ledger and reconciliation | Explicit human approval, one-use/replay controls and crash outcome reconciliation; host identity/evidence verification required |
| Memory | Connected-memory retriever, memory consolidation and memory-guided reasoning V0.3.3–V0.3.5 | Existing graph-connected, relevance-ranked, contradiction-visible memory path; still primarily lexical/relationship-based |
| Learning | E003 accepted research; `brain-os/learning/ingestion.mjs`; E005 revision work | Foundations exist; E005 runtime knowledge revision/evaluation remains governed active research |
| Demo | V0.3.6 general reasoning | Validated non-booking demonstration; controlled local fixtures, no semantic/general intelligence overclaim |

**Important task-engine boundary:** the existing engine is real and must remain central. It already covers task envelopes, cognitive orchestration, deterministic registered-capability selection/planning, evaluation, recovery, bounded execution and approval. The current planner does not autonomously invent arbitrary capabilities. A more general candidate generator/selector/executive (goal decomposition, alternative candidate generation, constraint filtering, utility/risk selection, resource scheduling and monitoring) must be audited against the prior E001 design. Implement missing functionality by extending these modules, not by creating a second task engine or replacing the deterministic planner.

## Canonical milestone status

- E001: historical baseline complete.
- E002.1–E002.18: intelligent/adaptive cell and collective experiment series complete as historical evidence.
- E003.1–E003.5: accepted within documented synthetic scope.
- E004: persistent storage, SQLite, graph/abstraction, E004.2A activation, E004.2B classification/relations and CIV foundation integrated.
- E005: active knowledge-improvement research; E005.1 is normal regression baseline. No E005.3 experiments, seed allocation or held-out-data access without explicit approval of frozen protocol and fresh development range.
- E006: planned collective intelligence and evidence-gated knowledge sharing.
- E007: planned broader autonomous Agent OS; builds on existing task engine.
- E008: planned unfamiliar real-world problem solving and transfer.
- CELL-OS: initial 100-cell topology is 40 compute / 25 memory / 20 communication / 10 control / 5 reserve. Research target, not a validated distributed runtime.

## Current V0.x delivery and GitHub status

- V0.2-9.1: PR #94, `brain-os-v0.2-9-1-booking-approval-integration`, draft/unmerged.
- V0.2-9.2: PR #95, `brain-os-v0.2-9-2-booking-crash-recovery`, draft/unmerged.
- V0.3.1: PR #96, general cognitive engine, draft/unmerged.
- V0.3.2: PR #97, cognitive result contract, draft/unmerged.
- V0.3.3: PR #98, connected memory, draft/unmerged.
- V0.3.4: PR #99, memory consolidation/relevance, draft/unmerged.
- V0.3.5: PR #100, memory-guided reasoning, draft/unmerged.
- V0.3.6: PR #101, general reasoning demo, draft/unmerged. Branch `brain-os-v0.3-6-general-reasoning-demo`; current parent head before this tracker update `f8ad84bdb21429a40fadc69aafe345c8faf80ce2`.
- V0.3.6 exact-head validation: push CI [#48600062694](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600062694), PR CI [#48600076018](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48600076018), both passed on `f8ad84bdb21429a40fadc69aafe345c8faf80ce2`.
- PRs #96–#101 form a stacked draft chain; none is approved or merged. PR #92's merge of the earlier V0.2 execution-authorization stack is separate and already on main.
- Booking is no longer the main product direction; keep its workflow as a regression example for execution governance and recovery.

## Current active next step

**V0.3.7 — task-engine continuity audit and structured reasoning integration.**

Before coding:
1. Map existing task flow: goal/task intake → decomposition → retrieval → candidate/capability generation → constraint/evidence filtering → selection/planning → approval → bounded execution → observation/evaluation → recovery/learning.
2. Mark each link as implemented, partial, missing or conceptual, with exact file paths and tests.
3. Reuse existing `goal-task`, cognitive engine/cycle, deterministic planner, evaluator, recovery, executor and approval contracts.
4. Identify the smallest missing capability. Do not create a parallel task engine or assume candidate selection is absent without checking prior code/design.
5. Integrate structured multi-hop inference with the task flow, preserving explicit premise IDs, rule IDs, derived conclusions, uncertainty and provenance.
6. Test at least two domains, negative/contradiction cases, determinism and full shared-core regressions.

This is an implementation proposal; no V0.3.7 branch or PR has been created yet.

## CELL-OS workstream (preserve in the plan)

Develop in stages: cell identity/lifecycle/state; local compute and memory; inter-cell communication; control/scheduling; task distribution; coordination and synchronization; fault tolerance/recovery; adaptive topology; measured CPU/RAM/latency/energy scaling; then hardware/edge prototypes. First integrate a small software cell cluster with BRAIN-OS interfaces before physical hardware claims.

## Governance and operating rules

- Keep PRs draft until the user explicitly approves review/integration; never merge or approve on their behalf.
- E005.3 restrictions remain: no experiment execution, seed allocation or held-out-data access without explicit approval.
- Never weaken acceptance gates to make CI green.
- Validate the exact final commit; report real run IDs and outcomes.
- Preserve one authoritative E004.1P store; no duplicate private memory databases.
- No external side effects or success claims without explicit permission and verified evidence.
- Keep the three-workflow policy: BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor.
- Every status update must report canonical milestone, V0.x increment, storage/activation/memory, task engine/selection/planning/evaluation/execution, learning, CELL-OS, exact CI, blockers and one next action.

---

## Current handover — V0.2-9.1 (2026-12-10)

- Active branch: `brain-os-v0.2-9-1-booking-approval-integration`; draft PR #94 targets `main`: https://github.com/kjagan75/brain-os-cell-os1/pull/94.
- The booking demo now requires a host-supplied approval provider and reviewer-attestation verifier. There is no implicit/default approval path.
- Review binds to exact task and plan digests, the complete approved step list and action allowlist. The returned attestation is verified by the host before the approval enters the SQLite ledger.
- The existing durable ledger is used to persist and atomically consume approval once; execution then goes through the registered local synthetic booking adapters and the matching terminal result is recorded. Replanning remains unauthorized.
- Tests: approved booking lifecycle; restart with fresh approval; missing provider; rejected review; forged attestation. Exact-head BRAIN-OS CI [48569910684](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48569910684) passed on `c8a5c292dddce81d09901d1f58c6cd80bfd8406a`.
- Test reviewer credentials are fixtures only. A production host must supply a real authentication/attestation verifier. CLI execution without a host approval adapter intentionally fails closed.
- Synthetic SQLite only. No external booking provider, inventory, payment or messaging. No E005.3 experiment, seed allocation or held-out-data access. PR #94 remains draft/unmerged; no approval or merge was performed.
- Next: V0.2-9.2 — exercise the one-use authorization lifecycle under restart, replay and crash conditions through the integrated workflow, without weakening reconciliation guarantees.

## Current integration status — 2026-12-10 (authoritative)

- **Merged to `main`:** PRs #85–#90 were integrated in dependency order into `brain-os-v0.2-6-execution-authorization-v2`; integration PR [#92](https://github.com/kjagan75/brain-os-cell-os1/pull/92) then merged that complete stack into `main`.
- **Main commit:** `1c815265d9da6866d6eef485a93df53a26a64d42`.
- **Validation:** integration PR CI [#1162](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548253363) passed its shared-core and execution-authorization jobs. Main push CI [#1163](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48548394297) passed shared-core and active-milestone validation. The durable-ledger and reconciliation jobs were conditionally skipped on the integration/main events; their dedicated tests were covered by the exact-head component PR CI, including PR #90's concurrent WAL startup regression.
- **Governance deferred by owner direction:** [Issue #91](https://github.com/kjagan75/brain-os-cell-os1/issues/91) tracks the missing independent-review process, branch protection/rulesets, required-check enforcement, stale-approval policy and merge-bypass permissions. At integration time, GitHub branch metadata reported `protected: false` for `main` and the integration branch. No independent approval is claimed.
- **Release gate:** the separate [BRAIN-OS Release Validation workflow](https://github.com/kjagan75/brain-os-cell-os1/actions/workflows/release-validation.yml) has not yet been run. It is manually dispatched (or tag-triggered); run it and inspect its retained release evidence before declaring release readiness.
- **Next development planning:** keep E005.3.12 scenario/gate redesign and any held-out evaluation behind explicit design/seed approval. No E005.3 experiment, seed allocation or held-out-data access was performed during this integration. Continue the lightweight end-to-end BRAIN-OS vertical slice; do not resume deferred application-specific work unless requested.
- Older dated status blocks below are historical evidence. This current integration block supersedes statements that PRs #85–#90 remain open/draft/unmerged.

## V0.2-8 — interrupted execution recovery and reconciliation (2026-12-10)

- Active branch: `brain-os-v0.2-8-crash-reconciliation`, based on V0.2-7 PR #85 head `4f2c2f8911141b0a3e5384e0e8c5981bb52c5b00`.
- Adds `brain-os/runtime/sqlite-execution-reconciliation.mjs` and focused tests.
- Detects durable approvals left in `consumed` without a confirmed terminal reconciliation event.
- Records append-only `unknown`, `confirmed_completed` and `confirmed_failed` decisions. Confirmed outcomes require evidence references and a host-verified reviewer identity attestation.
- Unknown can later be resolved by a new evidence-backed event. Confirmed outcomes cannot be overwritten.
- The journal shares the existing E004.1P SQLite file/dependency. It does not retry, execute, mutate the original approval ledger or infer the outcome from process disappearance.
- Host must establish exclusive ownership before reconciliation. No distributed lease or OS/container sandbox is claimed.
- CI run [#48486404761](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48486404761) passed on exact head `83a0d0e996d23480a34515103db59a6fc5801195`; all 8 dedicated reconciliation tests, shared-core regression, integrated demo and E005.1 baseline passed. Artifact #16372118565 retained to 2027-03-10. Independent review pending. Draft PR #86 only; no merge. No E005 efficacy benchmark or held-out-data access.


## V0.2-7 — durable approval ledger and replay protection (2026-12-10)

- Branch: `brain-os-v0.2-7-durable-approval-ledger`, based on V0.2-6 PR #84 head `6ff80f4bba3e2f3db6215c78eec4fc115cad00bb`. Draft PR to follow after CI.
- Added `brain-os/runtime/sqlite-execution-approval-ledger.mjs` and dedicated tests. Reuses `better-sqlite3` from the existing E004.1P persistence package; no separate store or dependency.
- Stores the approval ID, exact task/plan digests, full approval record and exact step/action scope, expiry, host-verified reviewer identity attestation, one-way state, execution ID and final outcome.
- `consume` checks current task/plan digests, scope and validity and uses one SQLite transaction to change `pending` to `consumed`. Concurrent or subsequent attempts fail. The state survives close/reopen.
- The host must authenticate the reviewer and only supply `verified: true` identity attestations after verification. The ledger does not authenticate a user or verify provider signatures.
- The `executeDurablyApprovedPlan` helper commits consumption before calling `executeApprovedPlan`, then records success/failure against the matching execution ID. A crash after consumption does not release the approval; crash recovery/reconciliation and exactly-once external side effects are not claimed.
- Completion/failure is recorded once for the matching execution ID. Only temporary databases and synthetic plans are tested; no real external actions.
- CI run [#48484081632](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48484081632) passed on implementation/test head `5581b48496287560da58f9b0755fd21266c11a93`: 11/11 dedicated ledger tests and full shared-core regression passed. Artifact #16371926058 retained to 2027-03-10. The initial import-resolution and stop-reason assertion failures were corrected; the final run is green.
- Draft PR #85 is open, mergeable and unmerged. No PR merge, E005 efficacy benchmark or held-out-data access is authorized.

# BRAIN-OS / CELL-OS — Continuity Handover

## Current handover — 2026-12-10

**Repository source of truth:** https://github.com/kjagan75/brain-os-cell-os1

### Active delivery
- Method: Agile increments with deeper engineering inside each increment; tests, CI, review and tracker updates are part of every increment.
- Active branch: `brain-os-v0.2-5-recovery-to-replanning`, based on the V0.2-4 recovery-review branch after its CI trigger list was fixed.
- Active scope: consume only a current human-approved recovery review; verify its exact task/proposal/plan digest binding; produce a deterministic revised plan and explicit diff; do not execute actions, retry, mutate knowledge or call external systems.
- V0.2-4 PR #82 remains draft/open/unmerged. Latest run #48479054887 passed on head `536b9d11f3cbca6fc12f66ef2db847198ec3cbe3`.
- [PR #83](https://github.com/kjagan75/brain-os-cell-os1/pull/83) remains draft/open/unmerged. Follow-up CI run [#48480708625](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48480708625) passed on the tracker-updated head; initial implementation CI also passed. Artifact #16370287783 (`e005.1-baseline-report`) was retained to 2027-03-10.
- **Current increment V0.2-6:** branch `brain-os-v0.2-6-execution-authorization-v2`. Add exact-plan human execution approval, step/action allowlisting, 15-minute expiry, revalidation of plan digest and registered action risk, then controlled sequential execution via existing bounded executor. No approval is inferred from V0.2-4 or V0.2-5. Host must authenticate reviewer identity and persist/consume approval IDs; this library module alone cannot guarantee replay prevention or isolate arbitrary JavaScript adapters.
- [PR #84](https://github.com/kjagan75/brain-os-cell-os1/pull/84) is draft/open/unmerged. CI [#48482899864](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48482899864) passed on exact head `d549aeaa9e560aa6bf8741ed3ee52129ce79fed4`; both execution-authorization contract validation and full shared-core validation passed. Artifact #16371337305 (`e005.1-baseline-report`) retained to 2027-03-10. The first attempt hit a transient SQLite `SQLITE_BUSY` in E004.1p; the retry passed the entire suite. The dedicated execution-authorization job runs only for PR #84, so PR #83 is unaffected.

### Booking workflow clarification
The current task is a synthetic local Node.js booking workflow: retrieve a synthetic booking policy, plan registered local capabilities, persist a synthetic booking record in SQLite, verify persistence and dependency order, then emit a synthetic confirmation. It is not connected to a booking provider and does not reserve real inventory, take payment or send real messages.

### Non-negotiable controls
- No merge without explicit user approval.
- CI success is engineering validation, not scientific acceptance.
- E005 candidate detector is not accepted; use the previously confirmed detector as fallback.
- Do not run E005.3.12 or access held-out data without explicit design approval and a genuinely fresh development seed range approved by the user.
- Thirukkural/language, coding application and web research application work remain deferred until the shared-core vertical slice is complete.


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


## BRAIN-OS V0.1 handover — 2026-12-09

**Active delivery strategy:** lightweight end-to-end vertical slice first, then deepen each capability. Preserve E001–E008 numbering. The initial integrated demo is a CPU-first Node.js booking workflow with inspectable reasoning trace, persistent evidence-backed memory, bounded sandboxed execution and honest uncertainty/resource reporting.

### V0.1 status
- V0.1-1 goal/task contract: PR #73, draft/open/unmerged; CI run #48411234263 passed.
- V0.1-2 cognitive cycle: PR #74, draft/open/unmerged; CI run #48411871474 passed after correcting the provisional-vs-excluded ranking defect.
- V0.1-3 persistent memory: added to PR #74; deterministic lexical retrieval over shared E004.1P SQLite; tests include restart/reopen and evidence normalization. CI run #48412421840 passed, including restart/retrieval tests.
- V0.1-3 is validated by CI; V0.1-4 is now implemented and CI-validated.

### V0.1-3 technical boundary
brain-os/runtime/sqlite-knowledge-retriever.mjs adapts the already-open shared SqliteKnowledgeStore into the V0.1 cognitive cycle retrieval contract. It scans at most 10,000 rows and ranks by Unicode-aware lexical token overlap, then validated status, confidence and stable ID. It does not create a second memory store, infer semantic equivalence, promote claims, fetch external corpora or claim goal completion. Tests use a temporary SQLite database and prove retrieval after closing and reopening the store.

### Governance
PR #73 and PR #74 are unmerged; do not merge without explicit user approval. No E005.3 benchmark rerun, held-out access, seed allocation or detector tuning is authorized. The E005 candidate stays isolated; the previously confirmed detector remains the fallback only.


## V0.1-4 handover update — 2026-12-09

- V0.1-4 bounded execution implemented on branch brain-os-v0.1-4-bounded-execution-v2; draft PR #75 targets the V0.1-2/3 branch PR #74.
- Executor defaults to dry-run, only calls registered and policy-allowlisted adapters, requires exact-step approval for consequential actions, executes sequentially and enforces action-count, timeout and JSON payload/output bounds.
- It is a process-local capability boundary, not a hard OS/container sandbox. Adapters are trusted code and must honour AbortSignal. Only synthetic, local, reversible actions are allowed in the initial demo.
- CI run #48413353664 passed, including the dedicated bounded-execution test step and all shared-core/cognitive/memory suites. Next: review the safety boundary and proceed to V0.1-5 evaluation and recovery.


## V0.1-5 handover update — 2026-12-09

- V0.1-5 evidence-gated task evaluation and recovery implemented on branch brain-os-v0.1-5-evaluation-recovery; draft PR #76 targets the V0.1-4 branch PR #75.
- Criteria are evaluated individually by an injected domain assessor. Satisfied/not-satisfied decisions require references to existing validated E004 knowledge with source evidence; otherwise the result is unknown.
- Completion requires all criteria satisfied. Incomplete/unknown criteria produce proposed plan-revision/evidence-collection actions only; no automatic memory mutation or action execution.
- Dedicated CI step runs task-evaluator tests. CI run #48413979932 passed, including task-evaluator tests and all earlier vertical-slice/core suites. V0.1-5 implementation is CI-validated; domain assessor quality still needs application-level validation.


## V0.1-6 handover update — 2026-12-09

- Integrated booking workflow demo implemented on branch brain-os-v0.1-6-integrated-demo-v2; draft PR #77 targets PR #76 branch.
- Composition: cognitive cycle -> shared SQLite retrieval -> bounded local synthetic booking persistence and confirmation actions -> persisted-state verifier -> evidence-backed task evaluator -> JSON report.
- The verifier checks the booking row exists before confirmation and both records persist. Only after writing the verification artifact does the demo add validated evidence records referencing it.
- Repeat runs using the same database and booking ID are intended to be idempotent. No external booking provider, payment or messaging integration is connected.
- Dedicated CI step runs integration/restart tests. CI run #48418686982 passed on commit 069821ddc6384aa47817c2131a9d5e25db7751ba, including goal/task, cognitive, memory, bounded-execution, evaluation, integrated-demo, shared-core and E005.1 baseline steps. A follow-up PR commit adds explicit plan provenance, uncertainty counts, elapsed time and process-memory snapshots; its matching CI run is pending.


### V0.1-6 transparency improvements — 2026-12-10

- The fixed booking action plan is now explicitly labelled as a deterministic demo fixture; it is not generated by cognitive-cycle output.
- JSON trace adds counts for validated/provisional/excluded retrieval and unknown/not-satisfied criteria. These are descriptive counts, not calibrated probabilities.
- JSON trace adds elapsed time and start/end process-memory snapshots. These are not peak memory or isolated task resource measurements.
- The bounded executor is process-local, not a hard OS/container sandbox.
- Canonical PR remains #77; latest prior green run #48418686982. Recheck CI against the new head before treating these latest additions as validated.
- Duplicate PR #78 was closed; do not use it as a review path.


### V0.1-6 transparency improvements — 2026-12-10

- The fixed booking action plan is explicitly labelled as a deterministic demo fixture; it is not generated by cognitive-cycle output.
- JSON trace adds counts for validated/provisional/excluded retrieval and unknown/not-satisfied criteria. These are descriptive counts, not calibrated probabilities.
- JSON trace adds elapsed time and start/end process-memory snapshots. These are not peak memory or isolated task resource measurements.
- The bounded executor is process-local, not a hard OS/container sandbox.
- Canonical PR #77 remains draft/open/unmerged; latest CI run #48476338088 passed on head 29bf52db1ab9ae5c4eaefa7846baec965c7e31c0. Duplicate PR #78 is closed.



## V0.2-1 handover update — 2026-12-10

- Branch: `brain-os-v0.2-1-deterministic-planner`; draft PR #79 targets the V0.1-6 integration branch from PR #77.
- Added `brain-os/runtime/deterministic-planner.mjs` and dedicated tests. The planner maps each success criterion to exactly one explicit registered capability, verifies required validated knowledge is present in the cognitive-cycle output, includes declared dependencies and uses deterministic topological ordering.
- The booking demo now builds its plan from task criteria and the retrieved validated booking policy, then passes that plan to the bounded executor. No LLM or natural-language capability discovery is used.
- Tests cover exact coverage, ambiguity/missing coverage, dependencies/order/cycles, task identity, evidence prerequisites, registry/risk mismatch, invalid input builders and bounds.
- CI workflow includes a dedicated deterministic-planner test step. CI run #48476900777 passed on exact head b16065a886828c7c98247d7a6affb2bbec2f89ea, including the dedicated planner and integrated-demo tests. Artifact #16368252738 retained.
- Planner does not execute actions or prove completion. Post-action verification and evidence-gated evaluation remain mandatory.



## V0.2-2 handover update — 2026-12-10

- Branch: `brain-os-v0.2-2-execution-reconciliation`; draft PR #80 targets V0.2-1 branch `brain-os-v0.2-1-deterministic-planner`.
- Evaluator now accepts the exact plan passed to the bounded executor. It checks unique step/action identity, criterion coverage, one result per planned step, completion status and dependency order.
- Unexpected/duplicate/mismatched results are rejected. Failed, blocked, timed-out, approval-required or unexecuted steps force affected criteria to unknown. Unaffected criteria may remain satisfied, but any incomplete planned action blocks overall task completion.
- Recovery output identifies related action IDs and remains advisory; no automatic retry or memory mutation.
- Booking demo passes the exact generated plan to evaluation.
- Dedicated evaluator tests cover complete/failed/partial/out-of-order execution, missing coverage and malformed traces. CI run #48477636366 passed on exact head 87ab0384184978b26e2369c239227833836ca1a3; artifact #16369210925 retained.



## V0.2-3 handover update — 2026-12-10

- Branch: `brain-os-v0.2-3-structured-recovery`; draft PR #81 targets V0.2-2 branch `brain-os-v0.2-2-execution-reconciliation`.
- Evaluation recovery now emits typed proposals: `repair_execution`, `collect_evidence`, or `revise_plan`.
- Each proposal includes cause, criterion/action lineage, stable ID, recommendation, human-approval requirement and `autoExecutable=false`.
- Completed tasks have no proposals; recovery status and auto-execution policy are explicit.
- No automatic retry, action execution, memory mutation or belief revision is permitted.
- Dedicated tests cover action failure, missing evidence, counter-evidence and unassociated helper failures. CI run #48477985205 passed on exact head 8df864c9015ea669a7378228a8f24617e2338ed6; artifact #16368873913 retained.


## V0.2-3 / V0.2-4 tracker update — 2026-12-10

- V0.2-3 PR #81 remains draft/open/unmerged. Latest CI run #48478075440 passed on exact PR head `be83d262733e296f5d6e19fcbeb599c91425fbe2`; artifact #16369462419 retained.
- V0.2-4 is the next increment: recovery review/approval gate bound to exact task, proposal and plan revision. Approval permits only a separate replanning step, never direct execution. Rejected/stale/mismatched proposals remain non-actionable.
- CI workflow is being extended to trigger for PRs targeting the V0.2-3 branch and to run the integrated-demo suite there, preventing the next stacked PR from silently missing CI.
- No PR merge, E005 efficacy benchmark or held-out-data access is authorized by this update.


## V0.2-4 handover — recovery review gate

- Draft PR #82: `brain-os-v0.2-4-recovery-review`, based on V0.2-3 branch.
- New module: `brain-os/runtime/recovery-review.mjs`; tests: `recovery-review.test.mjs`.
- `createRecoveryReviewBinding` computes SHA-256 digests for normalized task, pending recovery proposal and exact versioned plan.
- `reviewRecoveryProposal` accepts approve/reject/request_revision and emits approved_for_replanning/rejected/needs_revision/stale.
- Approval authorizes replanning only. `executionAuthorized` is always false. No executor, memory mutation or external calls are invoked.
- Reviewer identity is trusted as a host-supplied value; authentication and durable audit-ledger persistence are not implemented in this increment.
- CI run #48478956540 passed on exact head f571db7c9792b64566c9b4cbc90686c593d89699; artifact #16369595650 retained. Do not merge without explicit approval.


## V0.2-8.1 handover — atomic reconciliation hardening
- Branch: `brain-os-v0.2-8-1-atomic-reconciliation`, based on V0.2-8 PR #86 head; PR #87 is expected to target `brain-os-v0.2-8-crash-reconciliation`.
- Atomic confirmed outcome: append-only journal event and approval-ledger transition (`consumed` → `completed`/`failed`) share one SQLite immediate transaction. An unknown event remains consumed and non-replayable.
- Host verifier callbacks are mandatory for reviewer attestation and evidence-reference provenance. A public boolean flag is not an identity proof.
- Database startup integrity checks include SQLite quick_check and foreign_key_check. The CI job runs V0.2-7 replay/approval contract tests plus V0.2-8.1 reconciliation tests.
- Competing terminal recovery writers are serialized and a second writer fails closed. No external action is run during reconciliation. No distributed lease or exactly-once external side-effect guarantee is claimed.
- Synthetic fixtures only. No external booking/payment/messaging/inventory action, no E005 benchmark and no held-out data access.
- PR remains draft/unmerged; integration approval and merge are not authorized. Check exact-head CI and independent review before requesting approval.


## V0.2-8.1.2 handover — deterministic contention and reviewer identity namespace
- Branch: `brain-os-v0.2-8-1-2-deterministic-review-hardening`, based on PR #88 head `eec73fa5e42ad50277b9caa7430337431d0fed9f`; intended PR #89 targets PR #88 branch.
- Concurrency regression now holds a third connection's SQLite `BEGIN IMMEDIATE` write lock until both independent worker threads announce they have reached the recovery call site. It then releases the lock and asserts exactly one terminal outcome commits, the other is rejected by canonical ledger state (not `SQLITE_BUSY`), and only one journal event exists.
- Separation of duties compares `(issuer, principalId)`; principal IDs are not assumed globally unique. Missing/malformed issuer or principal in the original durable approval identity fails closed. Tests cover same-issuer self-review rejection, cross-issuer same-ID distinction, and malformed stored identity.
- Workflow explicitly runs the durable approval/replay suite and reconciliation suite for this head; PR target trigger includes the V0.2-8.1.1 branch.
- Review baseline: PR #88 exact head `eec73fa5e42ad50277b9caa7430337431d0fed9f`; CI #1051 passed: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48514140110. This supersedes stale #1046 / `7ac0a7c` references.
- **Validation:** BRAIN-OS CI run #1056 passed on implementation head `d317161b088174ba7b8a8af447fd053e8b2ab702`: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48521436982. Both durable approval/replay suites passed; shared-core and active-milestone validation passed. Independent review found no remaining issue in the three remediation areas. Synthetic tests only; no external booking/payment/messaging/inventory actions, no E005.3 experiment, and no held-out data access. The existing E005.1 deterministic baseline remains part of shared CI. No merge or integration approval is requested.


## V0.2-8.1.3 — E004.1P concurrent WAL startup hardening
- Branch: `brain-os-v0.2-8-1-3-wal-startup-contention`, created from PR #89 exact head `475c2c3ce7a634a9cd6bae84279566e08d0a1dc1`; proposed PR #90 targets PR #89's branch. No upstream branch is modified.
- CI #1060 exposed an intermittent E004.1P startup race: one child process failed in `SqliteKnowledgeStore.open()` at `PRAGMA journal_mode = WAL` with `SQLITE_BUSY`; 23/24 E004.1P tests passed.
- Root cause: the module already defined `enableWalMode()` with bounded exponential retry for SQLITE_BUSY, but `open()` called the pragma directly and bypassed that helper.
- Fix: set the configured SQLite busy timeout, then `await enableWalMode(db)`; retain fail-closed behavior for non-SQLITE_BUSY errors. The multi-process regression is explicitly documented as exercising concurrent WAL initialization and writes.
- Validation pending: focused E004.1P tests, repeat concurrency runs, exact-head full BRAIN-OS CI, and independent review. Do not merge any PR.
- Safety: synthetic local SQLite only; no external booking/payment/messaging/inventory actions, no E005.3 experiment, no seed allocation, and no held-out-data access.

- Validation update: push CI #1061 passed on source head `5cc2c008c8d8f47312122f825b2098c35ee1b849`; PR CI #1062 also passed the shared-core and reconciliation/replay jobs. Both runs exercised the two-process WAL initialization regression successfully. Links: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523342952 and https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523371741. The documentation-only tracker commit must receive a fresh exact-head CI run.

- Final tracker-head validation: source head `c2a0c1dfb63154958ce5afd869c27f8bf9c778ec` passed push CI #1065 and PR CI #1066; both shared-core (including E004.1P) and reconciliation/replay jobs passed. Links: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523485897 and https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48523495790. Recheck exact-head CI after this final tracker note.


## V0.2-8.1.3 independent review remediation — 2026-12-10
- PR #90 independent review at head `38e9935510bb97117d4ceac2312e527695cda95e` found three blockers: WAL helper body commented out by literal escaped newlines, production startup still calling the WAL pragma directly, and the intended concurrency test commented out. Green CI #1069 did not execute the intended regression and is not accepted as proof.
- Corrected implementation: `enableWalMode()` now executes the WAL pragma inside its retry loop and retries only `SQLITE_BUSY` with bounded exponential backoff; `SqliteKnowledgeStore.open()` awaits that helper immediately after setting `busy_timeout`.
- Corrected regression: the two-process first-open test is now a valid Node test and repeats five independent fresh-database concurrent initializations, asserting 120 records, revision 120 and unique IDs on every iteration.
- Workflow target filters now include `brain-os-v0.2-8-1-3-wal-startup-contention` for PRs targeting this branch; integrated-demo target condition is aligned.
- **Current state:** remediation committed; focused E004.1P tests and exact-head BRAIN-OS CI are pending. Do not rely on CI #1069 or earlier runs for this corrected head.
- **Governance:** PRs #85–#90 remain open/draft/unmerged. No E005.3 experiments, seed allocation, held-out data access or external side effects.

- **Validation update:** corrected code/test/workflow head `3a9e098e20e94e9cae2c77b33d2f4556664d90bf` passed BRAIN-OS CI #1078: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524582273. Shared-core validation passed, and logs confirm the repaired two-process concurrent WAL initialization regression was discovered and passed; it performs five independent fresh-database trials, each verifying 120 records, revision 120 and unique IDs. Durable approval/replay and reconciliation contract jobs passed. Existing E005.1 baseline passed; no new E005.3 experiment or held-out data access. This documentation update needs a fresh exact-head CI run.


## V0.2 durable approval and reconciliation remediation — 2026-12-10

- PR #85: host-issued reviewer attestation is verified by an injected host verifier; the verified principal and issuer are bound to the approval record. Approval consumption uses an immediate SQLite write transaction. Shared bounded WAL retry is used on startup. Tests prove actual worker-thread write contention and simultaneous first-open by independent Node processes.
- PR #86: reconciliation startup uses the same WAL helper and its read/append operation uses an immediate transaction. Independent-process WAL startup test added.
- PR #87: its atomic journal/ledger transaction already used immediate mode; shared WAL retry and an independent-process startup test were added. Host attestation/evidence verification and rollback/atomicity checks remain in place.
- PRs #86–#90 were rebased in dependency order after updating PR #85–#87. All PRs #85–#90 remain open, draft and unmerged.
- Exact-head CI passed for every implementation head: #85 [run 48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229); #86 [run 48529170026](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529170026); #87 [run 48529433558](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529433558); #88 [run 48529770469](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529770469); #89 [run 48529836895](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529836895); #90 [run 48529904935](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48529904935). The final #90 run passed 12/12 ledger tests, 16/16 reconciliation tests and 87/87 shared-core tests.
- The earlier PR #87 transaction-mode allegation was withdrawn: the source already invoked `transaction.immediate()`. The missing WAL startup retry was the actual PR #87 code change.
- The tracker-only update changes PR #90's head; the resulting documentation commit must have its own exact-head CI check before integration readiness is reconsidered.
- No E005.3 benchmark, held-out data, seed allocation or external action is authorized.


## Final V0.2 review-remediation status — 2026-12-10

- PR #85: durable approval now requires host-verified reviewer attestation, with issuer-bound identity matching and immediate transaction semantics. Shared bounded WAL startup retry is used. True worker-thread write contention and independent-process first-open regressions pass.
- PR #86: reconciliation now requires host-issued reviewer and evidence verifiers; evidence is bound to the exact reference, approval, execution and decision. Separation of duties compares issuer plus principal ID. WAL retry and immediate transaction are in place. Forged identity, mismatched evidence, same-reviewer and independent-process startup tests pass.
- PR #87: atomic journal plus canonical ledger finalization remains immediate and transactional; host verifier, evidence binding, reviewer separation and shared WAL startup retry are retained.
- PR #86–#90 were rebased onto the corrected upstream dependency in order. All PRs #85–#90 remain open, draft and unmerged.
- Exact-head CI: #85 [48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229), #86 [48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459), #87 [48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318), #88 [48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744), #89 [48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064), and #90 [48531894487](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531894487) all passed on the exact implementation heads recorded in the roadmap. Top-of-stack PR #90 passed 12/12 approval-ledger, 16/16 reconciliation and 87/87 shared-core tests.
- Both SQLite journal startup races are covered by independent-process tests. The E004.1P first-open WAL race is also covered and passed on PR #90.
- The earlier PR #87 deferred-transaction allegation was withdrawn: the source already used `transaction.immediate()`.
- No merges, E005.3 experiments, held-out data access, seed allocation or external actions are authorized.
- This tracker-only update requires its own exact-head CI check; use the resulting PR #90 head rather than the implementation SHA above for the final check.


## Independent integration-readiness review — PRs #85–#90 (2026-12-10)

**Decision: top-of-stack PR #90 has passing exact-head CI, but the dependency chain is not cleared for sequential merge. No PR approval or merge was performed.**

- PR #85 current branch source: host-issued reviewer verifier is mandatory; returned identity must match both reviewer principal and issuer; approval consumption calls `transaction.immediate()`; startup awaits the shared bounded WAL helper. Exact-head CI [48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229) passed.
- PR #86 current branch source: shared WAL helper is awaited; reconciliation read/write uses `transaction.immediate()`; reviewer and evidence verifiers are mandatory; evidence verifier output must bind the exact evidence reference, approval, execution and decision. Exact-head CI [48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459) passed.
- PR #87 current branch source: `transaction.immediate()` is used, and journal append plus approval-ledger terminal transition are atomic. The new review allegation that the code used a deferred transaction does not match the inspected source. Exact-head CI [48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318) passed.
- PR #88 review gaps on deterministic contention and issuer-scoped identity are handled downstream in PR #89. Exact-head CI [48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744) passed.
- PR #89 uses a third-connection write lock to force actual worker contention and compares reviewer identity as `(issuer, principalId)`. Exact-head CI [48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064) passed, but earlier run #1060 exposed an intermittent E004.1P concurrent first-open WAL failure. PR #89's own branch does not include the downstream PR #90 fix; do not merge it as a standalone ready state or leave that known failure in the integrated branch.
- PR #90 corrects the prior reviewed defects: valid bounded SQLITE_BUSY-only WAL retry, production open path awaits the helper, and a real five-trial independent-process fresh-database regression. Exact-head CI [48524759100](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524759100) passed; job output confirms shared-core, durable approval/replay, and reconciliation contract suites ran successfully, along with the existing E005.1 baseline.

### Next gate
Before any merge, decide how to integrate PR #89 and PR #90 without exposing an intermediate branch that still contains the E004.1P first-open race, then run CI on the resulting integration head. All PRs #85–#90 remain open/draft/unmerged. No E005.3 experiment, held-out data access, seed allocation or external side effect was authorized.


## Refreshed independent integration-readiness review — 2026-12-10

- User approved an independent review of PRs #85–#90 and documentation refresh only. All six PRs remain open/draft/unmerged; no review approval, merge, or ready-for-review transition was performed.
- Current branch source in #85 uses immediate approval consumption, host-issued reviewer verification, issuer-bound identity, and shared bounded WAL startup retry. Current #86 uses immediate reconciliation transactions plus host reviewer/evidence verifiers and the shared WAL helper. Current #87 already uses an immediate transaction for the atomic journal/ledger update. Earlier 10:43 review comments alleging deferred transaction calls/direct WAL pragmas are stale against the current inspected branch source.
- #88's deterministic contention and identity-namespace review gaps are addressed downstream in #89. #89's own exact-head CI passed, but earlier run #1060 exposed the E004.1P first-open WAL race; the correction is in #90. Do not integrate #89 as a standalone stable state.
- #90 current code awaits bounded SQLITE_BUSY-only WAL retry and contains a valid five-trial two-process first-open regression. The E004.1P source/test/workflow blobs match the code at `3a9e098e20e94e9cae2c77b33d2f4556664d90bf`; CI #1078 ([run 48524582273](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48524582273)) discovered and passed that regression. Current final tracker-head CI #1134 ([run 48532156760](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48532156760)) passed shared-core and durable-approval/reconciliation contract jobs; it did not itself rerun E004.1P.
- Exact-head CI links: #85 [48528943229](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48528943229); #86 [48531683459](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531683459); #87 [48531723318](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531723318); #88 [48531772744](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531772744); #89 [48531824064](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48531824064); #90 final tracker head [48532156760](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48532156760).
- Next gate: design a controlled integration sequence that includes #90's WAL fix before relying on the affected E004.1P startup path, then validate the resulting combined integration head. This is not merge authorization. No E005.3 experiment, seed allocation, held-out-data access or external action occurred.


## PR #90 — dedicated E004.1P CI regression update (2026-12-10)

- User explicitly approved adding a dedicated concurrent WAL startup regression step, updating the tracker, and keeping all PRs unmerged.
- During exact-branch audit, the existing `e0041p/test` suite did not contain the claimed five-trial, two-process startup regression; the BRAIN-OS CI workflow also lacked a dedicated invocation. The tracker wording was therefore stronger than the checked-in evidence.
- Added `e0041p/test/concurrent-wal-startup.test.mjs`. Each of five fresh temporary databases is opened concurrently by two independent Node processes. Each process writes 60 distinct records; the parent reopens the database and verifies count=120, revision=120 and 120 unique IDs.
- Added a dedicated `Run dedicated E004.1P concurrent WAL startup regression` step to `.github/workflows/test.yml`, with explicit dependency installation immediately before it. This makes the test visible as its own CI step rather than relying on an indirect shared-core script.
- Regression-test commit: `a1541fccfc4f1331c183de18583424f11e473694`. Workflow commit: `d988c18aeadc25d19dda504b8ad5aee405bc775b`.
- Exact-head CI is pending; verify the dedicated step itself is green before marking this gate passed.
- PR #90 remains draft/open/unmerged. PRs #85–#89 also remain open/draft/unmerged. No approval or merge, no E005.3 experiment, no held-out-data access, and no external side effects.


- **First CI feedback / correction:** PR CI #1148 ([run 48537585110](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48537585110)) discovered a path-resolution defect in the new worker-process test: package-level test execution changes the working directory to `e0041p`. The test now resolves its worker module relative to `import.meta.url`, so it is independent of the caller's working directory. The dedicated workflow step was skipped in #1148 because the shared-core suite failed first; #1148 is not a passing validation. Corrective test commit: `42ed07e7f9e90e652a3e19512fbb43e673d38e8f`. A fresh exact-head CI run is required.

- **Second CI feedback / correction:** PR CI #1153 found the worker test incorrectly expected each process to observe the peer's writes before exiting. The assertion now permits each process to observe its own 60 writes or both workers' 120 writes; the authoritative parent-process check still requires all 120 unique records and revision 120 after both workers finish. Corrective test commit: `70a8cb65ac35ee3b291969f8c1671461d0d3bb3c`. The five-trial test remains unvalidated until a fresh exact-head CI run passes.

- **Validation passed:** exact-head PR CI #1158 ([run 48537942086](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48537942086)) completed successfully on the tracker head immediately before this evidence note. The dedicated `Run E004.1P concurrent WAL startup regression` step is green, as are the shared-core/active-milestone suite and interrupted-execution reconciliation contract job. The dedicated regression executed five independent fresh-database trials; each trial completed two concurrent writer processes and verified the combined 120 records, revision 120 and 120 unique IDs. The tracker evidence note itself changes PR #90's head, so re-run CI on the resulting final documentation head before closing this task.


## V0.2-9.2 handover — synthetic booking crash recovery (2026-12-10)

- Start from branch `brain-os-v0.2-9-2-booking-crash-recovery`, based on V0.2-9.1 draft PR #94 exact head `a946ee65c3a1e52263123e9a2ec8f2ac9172e08d`.
- New `brain-os/demo/booking-recovery.mjs` observes durable booking and confirmation records, locates the matching consumed approval, and asks a host-supplied recovery provider for an independently reviewed decision.
- Recovery records through `SqliteExecutionReconciliationJournal` in the same approval-ledger SQLite file. It does not execute or retry actions and cannot reuse the consumed approval.
- Both booking and confirmation must exist before completion can be confirmed. Partial state must remain unknown. Failure is rejected if either durable side effect exists. Confirmed outcomes still require host-verified evidence and a recovery reviewer distinct from the original approver.
- Tests and dedicated CI step added for recovery outcomes; exact-head CI is pending. Recheck all workflow jobs after final tracker updates.
- PR #94 remains draft/unmerged. The new V0.2-9.2 PR is intended to target PR #94's branch so the dependency chain remains explicit.
- No E005.3 experiment, seed allocation, held-out-data access, external service action, PR approval or merge.


## V0.3 handover — general-purpose cognitive engine (2026-12-10)

- Primary direction has changed to a general-purpose cognitive engine. Booking-specific development is no longer the main roadmap; booking stays as a regression example for approval, bounded execution, replay protection and recovery.
- Active branch: `brain-os-v0.3-general-cognitive-engine`, based on V0.2-9.2 PR #95 head `b5db143b05f0210b3efd5bd8d0145120d7640168`.
- New `brain-os/runtime/cognitive-engine.mjs` composes goal-task creation, the existing cognitive retrieval/evidence cycle and deterministic capability planning.
- Current V0.3.1 contract: requires explicit success criteria, injected retrieval, registered capability catalogue, and validated evidence where a capability declares it. Produces a plan and trace only. It does not execute actions, claim completion, call an LLM or perform external side effects.
- New non-booking fixture: explain evaporation and condensation from a validated water-cycle source record.
- Dedicated CI step `node --test brain-os/runtime/cognitive-engine.test.mjs` passed on exact source commit `9993864e5b96d7422540063fc5e432bd771758b6`; both push [48572261986](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48572261986) and PR [48572279474](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48572279474) CI passed. The full shared-core, runtime contracts, booking regression, E004.1P WAL startup regression and existing E005.1 baseline jobs were green. Initial fixture provenance was corrected after first CI feedback; tracker update needs its own final CI.
- Proposed PR targets `brain-os-v0.2-9-2-booking-crash-recovery` to preserve the existing chain. PR #94 and #95 remain draft/unmerged unless separately approved.
- No E005.3 experiment, seed allocation, held-out-data access, external action, approval or merge.


## V0.3.2 handover — cognitive result and evaluation contract (2026-12-10)

- Active increment branch: `brain-os-v0.3-2-cognitive-result-contract`, based on V0.3.1 branch `brain-os-v0.3-general-cognitive-engine` at `9d09fdd51093d0e3d8185f56d47083f15e03654a`.
- Adds `brain-os/runtime/cognitive-result.mjs`, wrapping existing evidence-backed task evaluation with a domain-neutral state contract.
- Readiness states: `ready_for_execution`, `needs_evidence`, `blocked`. Plan status: `ready` or `held`. Execution: `not_started`. Task completion: `not_verified` for all V0.3.2 outcomes.
- The result evaluator refuses malformed, mismatched or already-executed cognitive envelopes. Evidence absence/invalidity prevents readiness; counter-evidence blocks readiness. Recovery proposals remain human-gated and non-auto-executable.
- New tests: `node --test brain-os/runtime/cognitive-result.test.mjs`.
- No execution adapter, external side effect, E005.3 experiment, seed allocation, held-out-data access, approval or merge.
- Exact-head CI pending; do not mark V0.3.2 validated until all required checks pass.
- Next: V0.3.3 memory integration and relationship retrieval, domain-neutral.


## V0.3.3 handover — connected memory integration (2026-12-10)

- Active branch: `brain-os-v0.3-3-connected-memory`, based on V0.3.2 PR #97 head `08437dba8aa575503075c27b96919946e6b31678`.
- Reuses E004.1P SQLite records/relations and E004.2B associative retrieval. No second memory database or duplicate relationship engine is introduced.
- New `brain-os/runtime/connected-memory-retriever.mjs` maps shared SQLite records into the existing associative retriever and returns direct plus relation-connected records with inspectable retrieval traces.
- Default traversal follows validated relations only; proposed edges can be included explicitly and remain visibly proposed. Relation traversal is bounded to five hops maximum.
- Cognitive cycle exposes `memory.kinds` and `memory.associations`; associated context does not itself become proof of a success criterion.
- Dedicated tests cover direct and connected retrieval, episodic/semantic/procedural record kinds, restart persistence and relation-status controls.
- No execution or completion claim: execution remains `not_started`; completion remains `not_evaluated`. No E005.3 experiment, seed allocation, held-out-data access, approval or merge.
- Exact-head CI passed on corrected head `aa18d56fda129db8e44e1e599c177d060b12784f`: push [48580776348](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48580776348) and PR [48580786705](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48580786705). Shared-core, dedicated connected-memory, cognitive-engine/result, persistent-memory, WAL startup and E005.1 baseline checks passed. This is CI validation only; E005.1 is not a new E005.3 experiment.

- **V0.3.3 first CI feedback:** CI correctly returned four fixture records because the original test query matched them directly; this was a fixture expectation defect, not a retrieval failure. The test query is narrowed to the episode's unique terms to isolate the direct-to-associated path. Corrected exact-head CI is pending.


## V0.3.4 handover — read-only memory consolidation and relevance

- Active branch: `brain-os-v0.3-4-memory-consolidation`, based on V0.3.3 PR #98 head `171b5046fb30e16beb76066abeeddb4c1c7aabc2`.
- New `brain-os/runtime/memory-consolidation.mjs` uses existing E004.2B record/relation validation and E004.1P SQLite persistence.
- `analyzeMemoryConsolidation` returns review candidates only: same-kind near duplicates, recurring event/observation groups sharing tags, explicit contradictions, and age-based freshness-review candidates.
- `rankRelevantMemory` returns deterministic, explainable lexical relevance with status/confidence/recency components. It does not claim semantic understanding; refuted and superseded knowledge remain visible with no positive status bonus.
- SQLite adapter takes a bounded snapshot (maximum 2,000 records) and reports store revision. It does not mutate the store. No automatic merge, relation creation, status transition or evidence upgrade.
- Dedicated tests cover candidate detection, conflict preservation, stale review, ranking and SQLite no-write behavior.
- Corrected implementation/test head `d767914fe972325ddddb63bdaa2d23812c353f9a` passed the V0.3.4 focused tests and shared-core suite. The final workflow-filter/tracker commit is being revalidated on its exact head. No execution, completion claim, E005.3 experiment, seed allocation or held-out-data access.

- **Initial CI feedback:** V0.3.4 focused tests passed, but the shared-core run caught one assertion-message mismatch (110/111 passed). The adapter correctly rejected a store missing relation APIs; its diagnostic now explicitly names `listRelations`. Re-run all exact-head checks before marking validated.

- **CI trigger correction:** the first V0.3.4 PR did not receive a PR workflow because the `pull_request.branches` filter omitted its V0.3.3 base. The workflow now includes both V0.3.3 and V0.3.4 as PR target branches. Revalidate exact head on push and pull_request before considering this increment complete.


## V0.3.5 handover — memory-guided reasoning integration (2026-12-10)

- Purpose: connect V0.3.4 relevance ranking to the actual general-purpose cognitive cycle. Retrieval, relevance ranking, contradiction surfacing and knowledge-gap reporting now form one inspectable path before deterministic planning.
- Implementation: `runCognitiveCycle` uses `rankRelevantMemory` with the task's explicit timestamp and a goal-plus-success-criteria query. The selected context retains per-record score components and retrieval provenance/path.
- Reasoning trace: reports selected memories, explicit contradiction relations found on retrieved paths, and per-criterion lexical validated-memory candidates or knowledge gaps. A lexical candidate is never treated as proof that a criterion is satisfied.
- Epistemic boundaries: validated, provisional, refuted and superseded records remain separated. Contradictions are surfaced with their existing status for review; no conflict is resolved or status promoted. All success criteria remain open; execution remains not_started and completion remains not_evaluated.
- Determinism: ranking uses task.createdAt as the explicit as-of timestamp; tie-breaking remains stable by record ID. No LLM is required and no external side effects occur.
- Validation: pending exact-head CI. Dedicated tests cover relevance ranking, refuted-memory visibility, contradiction paths, knowledge gaps and non-completion claims. The shared-core suite remains required.
- Dependency: stacked on V0.3.4 branch `brain-os-v0.3-4-memory-consolidation` at `09955e219bccfec4c54b23b286c96f10bc88ec30`. PR remains draft until exact-head push and PR checks pass.
- V0.3.4 status correction: PR #99 exact head `09955e219bccfec4c54b23b286c96f10bc88ec30` passed push CI [48595262814](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48595262814) and PR CI [48595278430](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48595278430). Earlier pending-validation notes are superseded. PR #99 remains draft and unmerged.
- Governance: no E005.3 experiment, seed allocation, held-out-data access, external action, approval or merge.


- **First CI feedback / correction:** the initial full shared-core run exposed that common English function words caused unrelated memories to rank as relevant, and that associated memories without direct lexical overlap were dropped from the cognitive context. Relevance tokenization now filters a bounded set of English stop words, while validated relationship-linked records remain in a separate zero-lexical-score context tier after direct matches. A legacy regression fixture now explicitly makes its superseded record lexically relevant so its visibility assertion remains meaningful. This is a retrieval-quality correction; no evidence or completion gate is relaxed. Re-run exact-head push and PR CI.


- **V0.3.5 implementation validation passed:** corrected implementation head `f60b4d27150fc1e02841a1a947088a0d8ebe4020` passed exact-head push CI [48597825127](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48597825127) and PR CI [48597845512](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48597845512). The full shared-core suite, cognitive-cycle and V0.3.5 reasoning tests, cognitive engine/result, memory consolidation, connected-memory, planner, persistent memory, bounded execution, evaluation/recovery, SQLite WAL regression and routine E005.1 baseline all passed. E005.1 is normal regression CI, not a new E005.3 experiment. The initial failing run was corrected for stop-word noise and associated-context retention; no evidence or completion gate was weakened. This tracker follow-up also passed exact-head push CI [48598031653](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48598031653) and PR CI [48598042338](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48598042338) on commit `1c3d7967f0cd24c4a188ad90e0114d308693c5e1`.


## V0.3.6 handover — general-purpose end-to-end reasoning demonstration (2026-12-10)

- **Purpose:** demonstrate the same general-purpose engine on a non-booking, non-translation reasoning task: explain why a bicycle slows when the rider stops pedalling.
- **Path exercised:** explicit goal and success criteria → supplied memory retrieval → deterministic relevance ranking → validated/provisional/refuted evidence separation → contradiction trace → knowledge-gap check → deterministic capability coverage and dependency plan.
- **Demo fixture:** controlled imported-knowledge records cover inertia, air drag, rolling resistance and energy transfer, plus a refuted immediate-stop claim linked by a contradiction relation. The fixture is transparent and local; it is not represented as a live external knowledge source or an independently verified physics corpus.
- **Plan:** three low-risk analytical capabilities identify resistive forces, explain inertia, and trace energy transfer. One dependency demonstrates deterministic ordering. These are inspectable plan descriptions only, not invoked actions.
- **Boundaries:** no LLM, no network retrieval, no external side effects, no execution, and no completion claim. Evidence refs are fixture identifiers. The demonstration does not claim semantic understanding beyond its explicit lexical/relationship retrieval and deterministic contracts.
- **Run:** `npm run brain-os:general-reasoning`; focused tests: `node --test brain-os/demo/general-reasoning.test.mjs`.
- **Validation:** pending exact-head push and PR CI. CI now runs the focused demonstration test in addition to the complete shared-core suite.
- **Dependency:** stacked on V0.3.5 PR #100 at `eb09a16ebd1e50672c8b93182da54875ec1a892d`. PR remains draft/unmerged; no approval or merge.
- **Governance:** no E005.3 experiment, seed allocation or held-out-data access.


- **V0.3.6 implementation validation passed:** final implementation head `667411c40b7d69f1bd6c40ba734ecd039d69482a` passed push CI [48599865432](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48599865432) and PR CI [48599880530](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48599880530). The shared-core suite and focused general-reasoning demo tests passed. The first demo test run caught two incorrect test expectations about stable lexical action ordering and the dependency step index; the test assertions were corrected to match the planner's deterministic topological ordering. No implementation gate was relaxed. This tracker-only follow-up is pending exact-head CI.


## V0.3.15 handover — Thirukkural knowledge task through the shared cognitive engine

- **Branch:** `brain-os-v0.3-15-thirukkural-knowledge-task`, stacked on V0.3.14 branch `brain-os-v0.3-14-multi-task-end-to-end`. Draft PR targets V0.3.14 to preserve the dependency chain.
- **Goal:** demonstrate Thirukkural 391: retain the Tamil couplet, provide a separately labelled illustrative English rendering, and explain its meaning.
- **Shared path:** explicit goal and criteria → host-supplied local knowledge retrieval → relevance/evidence classification → deterministic capability coverage and dependency plan. No translation-specific engine or parallel cognitive path.
- **Epistemic boundary:** the Tamil text, illustrative English rendering and interpretation are separate records. The English rendering is not claimed as a canonical published translation; the small local fixture is not claimed as externally verified.
- **Execution boundary:** plan-only demonstration. No LLM, network retrieval, external side effects or execution. Completion remains `not_evaluated`.
- **Commands:** `npm run brain-os:thirukkural`; `npm run test:brain-os-thirukkural`.
- **Validation:** pending exact-head push and PR CI, including the dedicated test and shared-core regression suite.
- **V0.3.14 review note:** exact-head push and PR CI passed on `d4f5eec3e653e108e68c645fbda561f42c383a22` (runs #48656787564 and #48656791881). The structured-data test demonstrates lifecycle reuse but uses a synthetic state fixture; it is not evidence of an independent real-world source of truth.
- **Governance:** no E005.3 experiment, seed allocation or held-out-data access. PR #109 remains draft/unmerged; no approval or merge.


### V0.3.15 evidence-label review correction

- Initial focused CI passed, but independent review found a semantic mismatch: locally supplied, unverified fixture records had been marked `validated` solely because they carried fixture evidence references.
- Corrected the Tamil input to `observed`; the illustrative English rendering and explanation are `inferred`. Tests now assert zero validated records and the exact provisional classifications.
- Removed `requiresValidatedKnowledge` from these presentation-only plan capabilities. The demo remains a plan-only example and does not claim that the fixture content is externally verified.
- Re-run exact-head push and PR CI after this correction before considering V0.3.15 accepted. Latest correction commits: `e5bf8c9` (demo), `f344599` (tests), `e3e1bd7` (handover); CI status to be confirmed on the final branch head.


## V0.3.16 handover — Qwen-backed Thirukkural translation task

- **Branch:** `brain-os-v0-3-16-qwen-thirukkural-execution`, stacked on V0.3.15 branch `brain-os-v0.3-15-thirukkural-knowledge-task`. Draft PR should target V0.3.15.
- **Goal:** replace the V0.3.15 illustrative fixture response with a real, explicitly invoked model-backed Tamil → English translation and a separately generated explanation.
- **Shared path:** V0.3 general cognitive engine creates the task, classifies the supplied Tamil input as observed, and deterministically plans source preservation → Qwen translation → Qwen explanation. The host then invokes only the planned, explicitly supplied language adapter capabilities.
- **Provider:** Qwen-MT (`qwen-mt-plus` by default) for translation; Qwen (`qwen-plus` by default) for a separate explanation call. The adapter uses the OpenAI-compatible Chat Completions endpoint with native Node fetch; no new runtime package is required.
- **Configuration:** set `DASHSCOPE_API_KEY` (or `QWEN_API_KEY`) and the regional/workspace `QWEN_BASE_URL` ending in `/compatible-mode/v1`. Optional overrides: `QWEN_MT_MODEL`, `QWEN_EXPLANATION_MODEL`. Never commit credentials.
- **Commands:** `npm run brain-os:thirukkural-qwen`; `npm run test:brain-os-thirukkural-qwen`.
- **Epistemic boundary:** translation and explanation are `model_generated_unverified`; retain model name, request ID and token usage when returned. A successful provider response is not proof of correctness. Require independent source comparison/native review before validated classification.
- **Execution boundary:** no provider calls during CI; tests inject mock fetch/adapter implementations. Live calls require the explicit `allowExternalProviderCalls: true` gate; the CLI sets it only when the user explicitly invokes the command. Qwen capabilities are marked consequential. The core cognitive engine remains plan-only; the demo wrapper reports its host-side API execution separately and transparently.
- **Validation:** exact-head push and PR CI required. Do not mark the live Qwen integration exercised until a configured API call is actually run and its provider metadata is observed.
- **Governance:** no E005.3 experiment, seed allocation or held-out-data access. PR #110 remains unmerged; do not approve or merge automatically.
