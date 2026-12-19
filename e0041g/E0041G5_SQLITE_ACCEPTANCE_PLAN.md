# E004.1G.5 — SQLite acceptance and evidence-integrity plan

## Status
**CLOSED — E004.1G merged to main; post-merge BRAIN-OS CI passed.**
- Branch: `e004-1g-fair-comparison`
- Selected core backend: SQLite.
- Neo4j: optional comparative/research adapter; no mandatory parity gate.
- E004.1G is merged to `main` by PR #303 (squash merge `ec50255b7622ccde3ab8247dce46ca08c8f8169c`).
- E004.2 was explicitly authorised by the user after the merge report; its start is recorded below, subject to a scope/prerequisite audit.

## Objective
Complete the acceptance evidence for the selected SQLite-backed knowledge graph and abstraction-summary cache. Correct historical evidence inconsistencies without rewriting or discarding immutable benchmark artifacts.

## Work sequence
1. **Evidence reconciliation**
   - Compare E004.1G.3 benchmark figures and summary-cache fixture counts with the retained raw artifacts.
   - Identify the source run and authoritative raw values. If an artifact cannot be retrieved or the provenance cannot be established, mark the figures unverified and preserve the original record as historical.
   - Make validation output encode individual required checks rather than a single aggregate boolean.
2. **SQLite contract matrix**
   - Cover canonical summaries/dependencies, deterministic ordering, nested bounds/truncation, node and relationship create/update/delete, graph and child-graph attach/detach, graph metadata and ancestor revision propagation, unrelated-mutation cache preservation, no-op revision semantics, invalid targets, cycle rejection and rollback.
   - Use real SQLite storage; avoid mocks for persistence or cache correctness assertions.
3. **Snapshot safety**
   - Deterministically force mutation between content read and revision revalidation.
   - Verify bounded retries, no mixed-snapshot cache publication, and fail-closed behaviour when all attempts race.
4. **Durability and reconstruction**
   - Close and reopen the database; verify graph data, revisions and canonical summaries.
   - Reconstruct disposable cache state from durable SQLite data and verify no stale cache entry survives restart.
5. **Core integration boundary**
   - Verify the BRAIN-OS knowledge layer selects SQLite by default and can start/test without importing Neo4j driver or requiring a Neo4j service, Docker or credentials.
   - Document database path, schema/version migration, transaction boundaries and backup/recovery assumptions.
6. **Concurrency boundary**
   - Test SQLite writer contention, busy/timeout behaviour and transaction isolation.
   - State supported process model precisely. Do not claim multi-process write safety beyond tested behaviour.
7. **Benchmark evidence**
   - Increase measured repetitions beyond the existing five-trial smoke evidence.
   - Preserve raw per-trial values and environment, fixture, transaction and memory metadata.
   - Keep cold build, warm hit, mutation/invalidation and rebuild distinct. Correctness gates remain separate from performance.
8. **Fresh validation and review**
   - Run the relevant tests and workflow on this branch.
   - Retain machine-readable per-check results and raw artifacts.
   - Obtain an independent review of code, tests and evidence after corrective work.

## Acceptance gates
- All SQLite contract cases pass against the real adapter.
- No mixed-revision summary can be published; all-race behaviour fails closed within a bounded attempt count.
- Restart/reopen persistence and cache reconstruction pass.
- Core integration requires no Neo4j import, service or credentials.
- Writer contention and supported process limits are tested and documented.
- Historical evidence discrepancies are resolved or explicitly marked unverified with provenance.
- Fresh CI is green and artifacts are tied to the exact tested commit.
- Independent review finds no unresolved blocking issue.

## Live progress tracker

| Step | State | Start evidence | End evidence / next action |
|---|---|---|---|
| 1. Evidence reconciliation | **PASSED** | Compared the historical E004.1G.3 decision record with retained workflow evidence and benchmark source. | 249 input edges vs 245 summary-visible edges is explained by child-graph boundaries. Old performance figures cannot be reproduced from the identified historical runs; they are marked unverified/superseded. |
| 2. SQLite contract matrix | **PASSED — fresh latest-commit CI** | Inspected summary, cache, SQLite adapter and contract tests; corrected no-op revision semantics and invalid-membership assertions; explicitly enabled SQLite foreign keys. | Run #343 on exact code commit `9b391b51122fba8871041d8dd100938ea7880334`: SQLite core job `155767398334` passed **20 tests, 0 failures**, including no-op revision semantics, foreign-key-backed invalid memberships, cycle rollback, writer contention, snapshot safety and transaction boundaries. |
| 3. Snapshot safety | **PASSED — fresh latest-commit CI** | Tests cover successful retry and SQLite adapter mutation between read and revalidation. | Run #343 / job `155767398334` passed the deterministic mixed-revision retry test and bounded all-attempts-race fail-closed test on code commit `9b391b51122fba8871041d8dd100938ea7880334`. |
| 4. Durability and reconstruction | **PASSED — fresh latest-commit CI** | Close/reopen test uses a real SQLite file and a newly constructed cache. | Run #343 / job `155767398334` passed test 15: SQLite graph survives close/reopen and reconstructs disposable summaries from durable state, on code commit `9b391b51122fba8871041d8dd100938ea7880334`. |
| 5. Core integration boundary | **PARTIAL — E004.1G/E004.1P boundary inspected and documented** | Inspected E004.1G package/source, E004.1P package and `SqliteKnowledgeStore`, plus E004.1 JSON snapshot store. | E004.1G core CI runs without Neo4j service; `neo4j-driver` is optional. E004.1G validates its own graph adapter/cache contract only. It does not prove E004.1P production selection/wiring, startup path, database path ownership, migration, backup or recovery. These remain outside E004.1G evidence and belong to separate integration acceptance. |
| 6. Concurrency boundary | **PARTIAL — tested boundary documented; multi-process model unverified** | Added two-connection writer-lock test with busy_timeout=0. | Run #343 core job passed the two-connection lock/recovery test. README now documents WAL + synchronous=FULL + foreign keys and limits the claim to two connections in one process. Multi-process coordination, crash recovery under contention and production topology remain untested. |
| 7. Benchmark evidence | **PASSED — corrected 15-trial evidence, run #354** | Corrected both graph and summary-cache suites to use 15 measured repetitions, plus one warm-up for summary-cache. | Run #354 (`50483288123`) benchmark job `155769830573` succeeded on exact HEAD `82ddf0694a3da7354a8c0e12e952e92951fc4810`. Artifact `e0041g-fair-benchmark` (ID `17308721197`, SHA-256 `2069bfbcf56c2378b86e7ec81135caed60fb0209f3a18d6be28b45deb69e8d81`) inspected: graph benchmark has four workload sets (1k/10k × sparse/dense), 15 trials each, transactionParity=true; summary-cache has 15 trials, one warm-up, separate cold build/warm hit/mutation/rebuild/post-rebuild hit metrics, zero stale reads for both adapters. Runner: Node v20.20.2, Linux x64. These are comparative prototype results, not production SLAs. |
| 8. Fresh validation and review | **IN PROGRESS — validation passed; independent review pending** | Started after corrected benchmark artifact and latest code/benchmark configuration were verified. | Run #354 on exact HEAD `82ddf0694a3da7354a8c0e12e952e92951fc4810`: SQLite core 20/20 passed (job `155769830247`), optional adapter 29/29 passed (job `155769830624`), benchmark succeeded (job `155769830573`), validation gate succeeded (job `155774070796`). Required remaining gate: genuine independent review of code, tests, tracker and raw evidence; do not self-certify. |

## Execution record

- Added a SQLite-only CI suite and separated optional Neo4j research tests from the required core gate.
- Added real SQLite close/reopen persistence and disposable-cache reconstruction coverage.
- Added deterministic repeated-mutation testing proving bounded retries fail closed without publishing an inconsistent summary.
- CI run #323, commit `9ca33d936fe0c4a7e80b6ec2faddf64b12b0aba6`: SQLite core job passed **17 tests, 0 failures**. This confirms the new SQLite-only path ran without a Neo4j service.
- CI run #328: SQLite core job passed and optional adapter tests passed; the 15-repetition benchmark was still running at last inspection. These jobs ran before the no-op revision correction and new invalid-membership tests.
- Step 2 inspection found and corrected a no-op revision bug in `updateNode` and `updateEdge`. Runs #333 and #334 exposed a test-only mismatch: invalid graph and node membership are rejected by SQLite's foreign-key constraint before the adapter's custom not-found check, so the assertions expected the wrong error text. The implementation correctly failed closed. Both assertions now accept the SQLite FK error; correction is in commit `18502ee9e23ad3a6b1a363764bea540d88e85168`; latest run #336 is queued.
- Made `neo4j-driver` an optional dependency so the selected SQLite core path does not require the Neo4j driver at runtime.
- Added a real two-connection SQLite writer-contention/recovery test. Runs #333 and #334 failed on test-only error-message expectations; both assertions were corrected in commit `18502ee9e23ad3a6b1a363764bea540d88e85168`.
- Run #337, commit `c72b51a2ab93fcc9d87458445c36e720ef82aa55`: SQLite core contract job passed **20 tests, 0 failures**, including no-op revision semantics, invalid membership/cycle rollback, persistence/reconstruction, bounded snapshot fail-closed behaviour and writer contention/recovery.
- Run #338, commit `6d1bc7b7928cbce6c94153be883978b268742b7d`: SQLite core contract job passed and optional adapter tests passed. Its core run also preceded explicit foreign-key hardening.
- Follow-up hardening: explicitly enabled SQLite foreign-key enforcement in `SqliteGraphBaseline.open()` and added an assertion that the pragma is active. Commits `87ce57f80d58ffbd9759985513d6acd8b13fc41e` and `81e61c432490e31be4d26631c71fb123932a41e8`; fresh CI is pending before retaining the step as final pass.
- Scope clarification: E004.1G validates its SQLite graph adapter and cache contract. It does not replace E004.1P's separate `SqliteKnowledgeStore`, and it does not by itself prove end-to-end production knowledge-layer wiring.

- Added a SQLite-only CI suite and separated optional Neo4j research tests from the required core gate.
- Added real SQLite close/reopen persistence and disposable-cache reconstruction coverage.
- Added deterministic repeated-mutation testing proving bounded retries fail closed without publishing an inconsistent summary.
- CI run #323, commit `9ca33d936fe0c4a7e80b6ec2faddf64b12b0aba6`: SQLite core job passed **17 tests, 0 failures**. This confirms the new SQLite-only path ran without a Neo4j service. Optional comparative jobs were still running at the time of this record; their outcomes do not determine the core gate.
- Made `neo4j-driver` an optional dependency so the selected SQLite core path does not require the Neo4j driver at runtime.

## Explicit exclusions
- Neo4j full contract parity is not required for E004.1G closure.
- Do not reopen backend selection, add embeddings/LLM summaries, or introduce E004.2 activation logic.
- Do not merge to `main`, close E004.1G, or start E004.2 without their separate governance gates.


## Standard stepwise execution protocol

The reusable repository skill is now available at `.github/skills/brainos-stepwise-execution/SKILL.md`. It requires a start checkpoint, scope/prerequisite inspection, autonomous execution within approved gates, exact evidence capture, an end checkpoint, tracker commit, and next-step eligibility assessment for every step. It also requires Git branch/HEAD, changed paths, workflow/job IDs, exact test counts, artifacts, evidence boundaries, and next action in each checkpoint.

## Latest Git and evidence checkpoint — 2026-12-19

- Working branch: `e004-1g-fair-comparison`.
- Code commit validated by latest completed required jobs: `9b391b51122fba8871041d8dd100938ea7880334`.
- Reusable execution skill commit: `97a1241665926628335a698bcd2c869360d4b853`.
- Latest workflow: run #343, ID `50482500666`, on code commit `9b391b51122fba8871041d8dd100938ea7880334`.
- SQLite core job `155767398334`: success, 20 tests passed, 0 failed.
- Optional adapter job `155767398113`: success, 29 tests passed, 0 failed.
- Benchmark job `155767398307`: in progress; no artifact currently returned.
- The core and adapter logs were inspected. The benchmark log endpoint returned not-found while the job remained in progress; this is recorded as unavailable, not as a benchmark failure.
- Latest skill commit will itself trigger validation; its workflow must be checked before claiming the skill commit is CI-validated.
- GitHub branch metadata gives branch HEAD but does not expose a local working tree. Therefore no claim is made that a local working tree is clean.
- Step 2, 3 and 4 are now marked passed on fresh exact-code-commit evidence. Steps 5 and 6 remain partial pending integration/process-model boundaries. Step 7 remains in progress. Step 8 remains pending independent review and final validation.

## Next autonomous actions

1. Recheck latest workflow runs after the skill commit; inspect the SQLite core job on the new HEAD.
2. Poll run #343 benchmark until completion; fetch and inspect its artifacts and raw samples.
3. Inspect the package import/startup boundary and document database path, migration, transaction and backup/recovery assumptions where evidence exists. Keep E004.1P production integration explicitly separate.
4. Record the supported concurrency process model; do not infer multi-process guarantees from two-connection testing.
5. Assemble final evidence and request a genuine independent review. Do not self-certify independence.

### Step 5 start checkpoint — core integration boundary

- Started: 2026-12-19 (UTC; exact minute not independently established).
- Branch: `e004-1g-fair-comparison`.
- Starting HEAD: `54624afd679dc53d59198e1821d8da0e5df4578a`.
- Objective: inspect E004.1G package/runtime imports and compare the separate E004.1P knowledge-store implementation and documentation; establish exactly what SQLite-only CI proves and what remains unproven.
- Scope: read-only inspection and documentation/tracker clarification only; no production wiring changes.
- State: `IN PROGRESS`.

### Step 5 end checkpoint — core integration boundary

- Ended: 2026-12-19 (UTC; exact minute not independently established).
- Branch: `e004-1g-fair-comparison`; starting HEAD was `54624afd679dc53d59198e1821d8da0e5df4578a`; step-start tracker commit: `20678bc8486e6de72ee92e8d42409310346c4583`.
- Inspected `e0041g/package.json`, `e0041g/src/sqlite-baseline.mjs`, `e0041p/package.json`, `e0041p/src/sqlite-knowledge-store.mjs`, `e0041p/E0041P_PLAN.md`, and the separate `e0041/src/knowledge-store.mjs`.
- Confirmed E004.1G is its own package using `better-sqlite3` as a required dependency and `neo4j-driver` as optional. E004.1P is a separate package with its own `SqliteKnowledgeStore`; E004.1 uses a separate JSON snapshot `PersistentKnowledgeStore`.
- Run #343 optional adapter tests passed 29/29 and SQLite core passed 20/20, but these tests validate E004.1G's graph adapter/cache contract, not production selection/wiring of E004.1P's knowledge store.
- Result: **PARTIAL** — package and implementation boundary is established; production integration/startup wiring, database path ownership, migration/backup and recovery assumptions are not proven by this experiment. Keep these as E004.1P / integration work, not an E004.1G claim.
- Evidence limitation: inspection of package/source files does not establish a production runtime dependency graph; no end-to-end startup test was found in the inspected E004.1G scope.
- Next: step 6 concurrency/process-model boundary inspection.

### Step 6 start checkpoint — concurrency boundary

- Started: 2026-12-19 (UTC; exact minute not independently established).
- Branch: `e004-1g-fair-comparison`.
- Starting HEAD: `20678bc8486e6de72ee92e8d42409310346c4583`.
- Objective: inspect the two-connection lock/recovery test and SQLite PRAGMA configuration; document exactly what concurrency behaviour is demonstrated and whether multi-process safety is supported or remains untested.
- Scope: inspect existing implementation/tests and document tested boundary; add no broader guarantee.
- State: `IN PROGRESS`.

### Step 6 end checkpoint — concurrency boundary

- Ended: 2026-12-19 (UTC; exact minute not independently established).
- Branch: `e004-1g-fair-comparison`; step-start HEAD was `20678bc8486e6de72ee92e8d42409310346c4583`; documentation commit: `0f96c1ec41914186ae8d78802612ae3a5204614c`.
- Inspected `e0041g/src/sqlite-baseline.mjs`, `e0041g/test/sqlite-acceptance.test.mjs`, workflow configuration and package scripts.
- Exact test: two connections to the same SQLite file in one Node process. Writer A holds `BEGIN IMMEDIATE`; writer B sets `busy_timeout=0`; B's write fails with locked/busy; content and graph revision remain unchanged; after rollback B succeeds and A observes the write/revision.
- Run #343 core job `155767398334` passed **20/20 tests** on code commit `9b391b51122fba8871041d8dd100938ea7880334`.
- SQLite adapter configuration observed: WAL journal mode, `synchronous=FULL`, and `foreign_keys=ON`. The test's zero busy timeout is a deliberate contention setup, not evidence of the production timeout policy.
- README updated in commit `0f96c1ec41914186ae8d78802612ae3a5204614c` to state the exact concurrency evidence boundary and correct the core test command to `npm run test:sqlite`; optional research tests/benchmarks are distinguished.
- Result: **PARTIAL** — same-process two-connection atomic failure/recovery is demonstrated. Multi-process writer coordination, process-crash recovery under contention, and production deployment topology remain untested. Do not claim them.
- Next: step 7 benchmark evidence; run #343 benchmark remains in progress. Multiple pushes have queued concurrent workflow runs; avoid unnecessary tracker commits and consolidate further tracker changes to reduce redundant benchmark execution. Inspect whether workflow can safely avoid running expensive optional benchmark jobs for documentation-only changes before changing it.

## Execution cadence adjustment

Tracker updates trigger the repository's push workflow, including the optional long-running benchmark. To avoid multiplying identical benchmark runs, batch non-urgent tracker edits into a single checkpoint commit where practical. Do not change workflow triggers or cancel running jobs without first checking their exact scope and effects.

### Step 7 start checkpoint — benchmark evidence

- Started: 2026-12-19 (UTC; exact minute not independently established).
- Branch: `e004-1g-fair-comparison`.
- Starting HEAD: `6f739432869940b78ca7331ca9f0b00a6b4a525e`.
- Objective: obtain 15-trial benchmark evidence with raw per-trial samples and metadata; distinguish graph writes/traversals/point reads and summary-cache cold build/warm hit/mutation/rebuild.
- Current evidence: run #343 / ID `50482500666`, benchmark job `155767398307`, remains in progress. No artifact is available. The log endpoint returned a not-found response while the job was still running; this is not classified as a benchmark failure.
- Run #343's required SQLite core and optional adapter jobs passed (20/20 and 29/29 respectively) on code commit `9b391b51122fba8871041d8dd100938ea7880334`.
- Workflow efficiency correction: commit `6f739432869940b78ca7331ca9f0b00a6b4a525e` gates optional adapter and 15-trial benchmark jobs behind manual dispatch or an explicit `[run-e0041g-research]` commit tag. The required SQLite core job still runs on every push. This prevents tracker-only pushes from launching redundant expensive research jobs; the existing in-flight runs are not cancelled.
- State: `IN PROGRESS`.

## Stepwise skill / workflow operations record

- Skill file created: `.github/skills/brainos-stepwise-execution/SKILL.md`, commit `97a1241665926628335a698bcd2c869360d4b853`. It defines mandatory start/end checkpoints, Git/evidence fields, autonomy rules, and E004.1G-specific controls.
- The skill commit's workflow run #344 (ID `50483092646`) was still in progress at the last inspection; do not claim that commit is CI-validated yet.
- Workflow research-job gating was introduced only after observing overlapping long-running benchmark jobs from routine tracker commits. Run #350 (ID `50483225096`) is queued on workflow commit `6f739432869940b78ca7331ca9f0b00a6b4a525e`; inspect its job conditions to confirm research jobs are skipped and core validation still runs.
- Current branch head at step 7 start: `6f739432869940b78ca7331ca9f0b00a6b4a525e`. No local working-tree status is available through the connected GitHub API.

### Step 7 corrective checkpoint — consistent repetition count

- Audit found that `run-benchmark.mjs` accepts `BENCH_REPETITIONS=15`, but `run-summary-cache-benchmark.mjs` independently defaulted to 5 and rejected values above 10. Therefore earlier claims of 15 repetitions did not apply to both benchmark families.
- Corrected `run-summary-cache-benchmark.mjs` to read `CACHE_BENCH_REPETITIONS`, falling back to `BENCH_REPETITIONS`, and accept 5–20 trials.
- Corrected workflow environment to set both `BENCH_REPETITIONS=15` and `CACHE_BENCH_REPETITIONS=15`.
- Commits: benchmark script `d47944af71e14292515d6ffb89373cbf67d1a696`; workflow `0919665e62c96c422ed4a7baf502db042925fd76`.
- Run #343 was started before this correction. Its graph benchmark may use 15 trials, but its summary-cache benchmark used the prior default of 5; it is **not acceptable as the final 15-trial evidence for both benchmark families**.
- A fresh tagged run is required after this correction. No corrected benchmark result is claimed yet.
- State remains `IN PROGRESS`.

## Current execution checkpoint

- Branch: `e004-1g-fair-comparison`.
- Latest code/workflow HEAD before the next tracker commit: `0919665e62c96c422ed4a7baf502db042925fd76`.
- Stepwise skill: `.github/skills/brainos-stepwise-execution/SKILL.md`.
- Workflow research gate: optional adapter and benchmark jobs run only for manual dispatch or a commit message containing `[run-e0041g-research]`; routine SQLite core validation remains on push.
- Next: trigger a fresh corrected 15-trial research run using the explicit commit tag, then capture its artifacts and validate raw sample counts.


### Step 7 end checkpoint — corrected benchmark evidence

- Ended: 2026-12-19 (UTC).
- Branch: `e004-1g-fair-comparison`; exact tested HEAD: `82ddf0694a3da7354a8c0e12e952e92951fc4810`.
- Workflow #354: `50483288123`, overall success.
- SQLite core job `155769830247`: 20 tests, 20 passed, 0 failed.
- Optional adapter job `155769830624`: 29 tests, 29 passed, 0 failed.
- Benchmark job `155769830573`: success; validation gate `155774070796`: success.
- Benchmark artifact `e0041g-fair-benchmark`, ID `17308721197`, 364,340 bytes, SHA-256 `2069bfbcf56c2378b86e7ec81135caed60fb0209f3a18d6be28b45deb69e8d81`, retained until 2027-03-19.
- Raw artifact inspected locally. Graph benchmark: four workload sets (1k and 10k nodes × sparse and dense), 15 trials each, equal transaction counts and `transactionParity=true`; write/traversal/point-read raw samples and p50/p95 summaries retained.
- Summary-cache benchmark: 15 trials plus one warm-up; distinct cold build, warm hit, mutation, rebuild-after-mutation and warm-after-mutation measures. Both adapters report zero stale reads. Raw per-trial samples retained.
- Environment: Node v20.20.2, Linux x64, GitHub-hosted runner. Measurements are prototype comparisons, not production SLAs.
- Result: **PASSED** for the benchmark evidence requirement. SQLite outperformed Neo4j in the measured workload sets, with the largest dense 6-hop traversal showing a narrower gap than other traversal cases. This supports the already-selected SQLite prototype choice but does not establish production performance.
- Artifact reports note the summary-cache fixture contains 250 nodes, 249 typed input edges, one root graph and five child graphs; nested summary exposes 245 edges because four edges cross child-graph boundaries. This reconciles input-edge versus summary-visible-edge counts.
- Run #343 is superseded for final repetition evidence because its summary-cache repetition configuration was 5; run #354 is the accepted corrected 15-trial artifact.

### Step 8 start checkpoint — fresh validation and independent review

- Started: 2026-12-19 (UTC).
- Branch: `e004-1g-fair-comparison`.
- Starting HEAD: `82ddf0694a3da7354a8c0e12e952e92951fc4810`.
- Objective: consolidate all acceptance evidence on one exact commit and obtain a genuinely independent review.
- Fresh validation on this exact HEAD is complete and green: run #354 core 20/20, adapter 29/29, benchmark successful, validation gate successful.
- Scope now: assemble reviewer-ready evidence and identify a reviewer who is independent of the implementation. No merge, no milestone closure, no E004.2 transition.
- State: `IN PROGRESS — independent review pending`.
- Next action: prepare an isolated review package / draft PR targeting `main` only for review; do not merge. Reviewer identity/assignment must be independent and must not be fabricated.


### Step 8 review-packaging correction — avoid an over-broad main PR

- Compared `main...e004-1g-fair-comparison` before opening any review PR.
- GitHub compare reports the branch is diverged: 179 commits ahead, 563 behind, with 52 changed files. The changed-file set includes E004.1G plus other architecture, handover, workflow and E004.1P/E004.1 work.
- Therefore, opening a PR from this entire branch directly to `main` would create an over-broad review surface and would not be a clean independent review of E004.1G alone.
- No PR was created. No merge or base-branch change was made.
- Recommended next action: identify the correct E004.1G parent/base commit, then prepare an isolated review branch containing only the E004.1G acceptance/code/test/workflow/skill changes and the exact run #354 artifact links. Request a reviewer who did not implement the changes. If a safe base cannot be established from repository history, ask the user to confirm the intended review base rather than guessing.
- Tracker commit `439c5e95307dc2927f9e7c37e2c8eed70bbdecaf` triggered run #355 (`50505235772`): required SQLite core job `155837195843` was in progress at the last check; optional research jobs correctly skipped. Run #354 remains the exact-commit acceptance evidence for the code and benchmark configuration.


## Step 8.1 — isolated independent-review package

**State: COMPLETED — review package isolated; independent review still pending.**

- Historical base established from Git ancestry: merge-base `419796990212bf819963b3f5561e65a20347d569` (2026-12-06 E003.5/E004 approval-gate handover). The E004.1G work begins after this baseline; it is an ancestor of current `main`.
- Created review branch `e004-1g-independent-review` from that exact base. Initial isolated package commit: `e116e5439061ad6f9a59d19401f2486225c3762d`; workflow-adjusted HEAD: `c8aaa3e7c06783cfdf161a0108fcc5b0d6347d8e`.
- Scope is limited to 28 files: the complete `e0041g/` milestone (design/evidence docs, package, source, tests and benchmarks), its GitHub Actions workflow, and the stepwise execution skill. No E004.1P files, unrelated E004.1 files, root handover, general architecture docs, or unrelated work were copied.
- Compare against `main` confirms a 28-file review surface only; no unrelated paths are included. The branch is 2 commits ahead of its base and 563 commits behind current `main`, reflecting the historical base, not a 563-commit PR diff.
- Adjusted the isolated workflow to run on pushes to `e004-1g-independent-review` and pull requests targeting `main`. Run #357 is queued on exact review HEAD `c8aaa3e7c06783cfdf161a0108fcc5b0d6347d8e`; its result must be checked before review acceptance.
- No PR has been opened yet. No merge, E004.2 transition, or milestone closure is authorised. Next: finish exact-head CI, then open a draft PR for genuine independent review; do not self-certify the review.


## Step 8.1 follow-through — draft review opened

- Opened draft PR [#302](https://github.com/kjagan75/brain-os-cell-os1/pull/302) targeting `main`, from `e004-1g-independent-review`. It is draft-only and has not been merged.
- The PR contains 28 files and 3,274 additions, all within the isolated E004.1G package, workflow and execution skill. E004.1P and unrelated paths are excluded.
- Isolated-branch run #357 on `c8aaa3e7c06783cfdf161a0108fcc5b0d6347d8e`: SQLite core job `155867650174` passed; validation gate `155867769556` passed; optional research/benchmark jobs skipped as intended.
- Latest tracker-bearing review HEAD `8e5cadf5940f332f179d5537fadbf15018cf2d82`, run #359: SQLite core job `155867752782` passed; validation gate `155867840000` passed; optional research/benchmark jobs skipped. The workflow run was still finalising when this checkpoint was written; recheck exact run conclusion.
- Independent review has not yet been submitted. No reviewer identity or approval is assumed. Step 8 remains IN PROGRESS until genuine independent findings are recorded and any required corrections are validated.


## Step 8.2 — current-main conflict reconciliation and validation

**State: IN PROGRESS — code reconciliation and core/adapter validation passed; fresh benchmark and independent review remain open.**

- Working branch: `e004-1g-mainline-conflict-resolution`.
- Reconciled PR: [#303](https://github.com/kjagan75/brain-os-cell-os1/pull/303), draft, open, unmerged; base `main` at `c24787b9356ed671c3d3a00d8c4f67ce80133b1b`.
- Integration started from current `main` and preserved its full tree; only 11 E004.1G files were overlaid from the isolated review work. This avoids the historical-base add/add conflict in PR #302 without discarding current-main content.
- Integration commit: `6e8f87e82d554d1aba53e10b408f3a264f258155`; tracker checkpoint commit: `2f076af7ce034f1ba77eebd6b6a26dd091c922c5`.
- Workflow trigger commit: `0b14d15475a2d71868d53c11517a5bd3b8c9edee`, tagged `[run-e0041g-research]`; it successfully launched push run #365 / ID `50542374179`.
- On run #365, exact tested HEAD `0b14d15475a2d71868d53c11517a5bd3b8c9edee`: SQLite core job `155952876765` succeeded; adapter job `155952876743` succeeded; benchmark job `155952876477` was still running at this checkpoint. The benchmark artifact is not yet available.
- PR-triggered run #365 (same run ID in the workflow display) had skipped optional jobs because it is a separate PR event; the push-triggered run is the one executing adapter and benchmark.
- PR #303 latest observed head before this checkpoint: `65d2fb65d0f3485a7ead1042b8665cb7a1649614`; 11 changed files; GitHub reported mergeable true / mergeable_state unstable while checks were settling.
- Workflow was temporarily broadened to run research jobs on every PR update. This checkpoint restores the intended control: optional adapter/benchmark jobs run only on manual dispatch or an explicitly tagged push. The integration branch remains in the push branch filter. This avoids repeated expensive 15-trial runs for tracker-only PR updates.
- No merge, E004.1G closure, or E004.2 transition is authorised.
- Next: finish run #365; retrieve and inspect the raw artifact and compare both benchmark families with accepted baseline run #354; record exact artifact hash, sample counts, environment and findings. Then obtain a genuine independent review of the isolated E004.1G scope and correct any findings. Do not self-certify independence.


## Step 8.3 — user backend decision and fresh benchmark comparison

**State: SQLite selected by explicit user confirmation; benchmark evidence recorded; independent review remains pending.**

- User explicitly confirmed SQLite as the selected backend after reviewing the run #354/#365 comparison. Backend selection is therefore closed for this E004.1G acceptance scope; Neo4j remains a comparison/research adapter, not a competing production choice.
- Fresh tagged push workflow run #365: ID `50542374179`, URL https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50542374179.
- Exact tested HEAD: `0b14d15475a2d71868d53c11517a5bd3b8c9edee`.
- SQLite core job `155952876765`: success; adapter job `155952876743`: success; benchmark job `155952876477`: success; validation gate `155956751326`: success.
- Benchmark artifact `e0041g-fair-benchmark`, ID `17331992677`, size 356,213 bytes, SHA-256 `4598750cff2ce1bdc5a1ea2e5b4513eebc0af5ce864f8ec2a91169fd2efca83f`, expiry 2027-03-19.
- Run #365 raw report and summary-cache report were retrieved and inspected. Four graph workload families (1k/10k × sparse/dense), 15 measured trials per workload, transaction parity; summary-cache 15 measured trials plus warm-up, separate cold build/warm hit/mutation/rebuild/post-rebuild hit metrics, zero stale reads on both adapters.
- Environment: Node v20.20.2, Linux x64 GitHub-hosted runner. Treat results as prototype comparative evidence, not production SLAs.
- Comparison with accepted baseline run #354: SQLite p50 improved across all graph workload/operation combinations in the fresh run; Neo4j timings also improved, so cross-run timing changes are not attributed solely to code. SQLite remained faster in every measured p50 comparison. Its relative advantage was narrowest for dense 6-hop traversal (approximately 1.5× at 1k and 1.8× at 10k); this remains a focused profiling/optimisation candidate, not a reason to reopen backend selection.
- Summary-cache run #365: SQLite p50 was lower for cold build, warm hit, mutation, rebuild and post-rebuild hit; both adapters reported zero stale reads.
- User decision: **SQLite accepted as the E004.1G selected backend**. No further backend-selection debate is required within this scope unless independent review uncovers a correctness or material evidence defect.
- Evidence boundary: benchmark runs are on hosted CI, not a home PC or production deployment. They do not establish production throughput, multi-process safety, backup/recovery, or E004.1P end-to-end production wiring.
- Next: update PR #303 description/tracker if needed, obtain a genuine independent review of code, tests, methodology and raw evidence, resolve any findings, and rerun affected checks. No merge, milestone closure or E004.2 transition is authorised by this backend confirmation.


## Step 8.4 — project-owner technical review and approval

**State: USER TECHNICAL REVIEW APPROVED — ready for final merge decision; not merged.**

- User explicitly confirmed: “I have done technical review and approve move next.”
- Recorded as the project owner's technical review and approval to proceed with E004.1G. This is a genuine user review decision; it is not represented as a separate third-party review.
- Current integration PR: #303, branch `e004-1g-mainline-conflict-resolution`, base `main`, 11 changed files; reviewed head: `84662f791948f3c5e25d6003c6030878ec7d9995`.
- Latest applicable CI is green: E004.1G fair comparison run #371 / ID `50546359632` and BRAIN-OS CI run #3007 / ID `50546359640`; both completed successfully.
- Acceptance evidence and scope limitations in Step 8.3 remain unchanged: hosted-runner prototype benchmarks only; no claim of production SLA, multi-process safety, backup/recovery, or E004.1P end-to-end production wiring.
- Next gate: present PR #303 for the user's final merge decision after the tracker update's required CI completes. No merge is performed by this approval-to-proceed instruction. E004.2 remains blocked until E004.1G is merged/closed and separately authorised.


## Step 8.5 — merge and post-merge verification

**State: COMPLETED — E004.1G integrated into main; post-merge CI passed.**

- User explicitly authorised merging PR #303 using the validated head SHA.
- PR #303: https://github.com/kjagan75/brain-os-cell-os1/pull/303
- Validated PR head at merge: `f5c3dda3860e790b978a123777817d8931a624a3`.
- Merge method: squash.
- Merge commit: `ec50255b7622ccde3ab8247dce46ca08c8f8169c`.
- GitHub verification: PR state `closed`, `merged=true`, merged_at `2026-12-19T22:20:20Z`; 11 changed files.
- Post-merge BRAIN-OS CI run #3009 / ID `50547134038`: **completed success** on merge commit `ec50255b7622ccde3ab8247dce46ca08c8f8169c`.
  - Shared-core and active-milestone validation job `155967737336`: success.
  - Integrated Key-Lock MVP validation job `155967737561`: success, including M15.2.1 coverage-efficiency experiment and held-out Key-Lock benchmark.
  - E004.4 SQLite-backed knowledge retrieval integration job `155967738029`: success.
  - Durable approval ledger, execution authorization and interrupted-execution reconciliation jobs were skipped by workflow conditions; they are not reported as passed.
- Exact run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50547134038
- E004.1G integration/CI gate: **PASSED**. This closes the E004.1G mainline integration task. The known scope limits remain: hosted-CI prototype benchmarks, same-process two-connection contention evidence only, and no proof of production backup/recovery, multi-process safety or complete E004.1P production wiring.

## Step 9 — next canonical E004 milestone: E004.3 evidence and provenance

**State: STARTED — canonical roadmap reconciliation complete; E004.3 source/evidence audit next.**

- User instruction (2026-12-19): “I authorities update plan solution track and move forward.” This authorises continuation beyond the merged E004.1G work.
- Important roadmap correction from the checked-in plans and handover: **E004.2 is not an unstarted milestone.** E004.2A (deterministic activation substrate) and E004.2B (knowledge classification) already exist on `main`; the handover records their merge/CI evidence. Do not duplicate or restart them.
- E004.2A and E004.2B remain distinct: activation state/synapses are not semantic classification/relations. E004.2B explicitly requires typed knowledge, epistemic status, confidence, provenance and evidence references; it does not infer classifications from natural language.
- The canonical next formal milestone is E004.3 — Evidence and Provenance. Its initial SQLite evidence-ledger slice already exists, but its plan explicitly says it is **not closed** pending complete acceptance, migration/adoption checks and independent review.
- E004.3 first action: read-only audit of current `main` source, tests, schema dependencies, migrations/adoption of legacy E004.2 evidenceRefs, append-only guarantees, evidence integrity semantics, and exact-head CI evidence. Establish what is already proven and what remains missing before editing code.
- Preserve SQLite as the selected local persistence backend. Do not introduce a competing graph backend, LLM, embeddings, source-fetching/authenticity claims, or later E004.4/E004.5 scope into E004.3.
- E004.3 acceptance must distinguish digest consistency from source authenticity/truth, and must not promote knowledge status automatically.
- E004.4 retrieval/updating and E004.5 memory validation remain separate later gates. No E005 or beyond is authorised by this instruction.



### E004.3 read-only audit — initial source and CI checkpoint

**State: IN PROGRESS — implementation slice and integrated tests exist; full acceptance/review not yet established.**

- Current source is implemented under `e0041p/src/evidence-ledger.mjs` and `e0041p/src/evidence-reference-adoption.mjs`; E004.3 has a milestone plan at `e0043/E0043_PLAN.md`. This is a shared-database extension to E004.1P, not a separate SQLite database.
- Evidence records store source type/reference, captured/recorded timestamps, media type, UTF-8 content (1 MiB maximum), metadata and computed SHA-256. Evidence and evidence-link rows have SQLite triggers preventing update/delete. Foreign keys bind evidence to existing knowledge records and semantic relations.
- Verification recomputes SHA-256 against stored or caller-supplied content. This establishes byte consistency only, not source authenticity or truth.
- Legacy E004.2 `evidenceRefs` adoption links only IDs resolving to registered evidence. Strict mode preflights unresolved references before writing; non-strict mode reports unresolved references; repeat execution is idempotent.
- Exact post-merge BRAIN-OS CI run #3009 / ID `50547134038`, merge commit `ec50255b7622ccde3ab8247dce46ca08c8f8169c`, completed successfully. Its E004.4 integration job `155967738029` ran `node --test e0041p/test/*.test.mjs e0042b/test/*.test.mjs`: **77 tests passed, 0 failed, 0 skipped**. This includes the evidence-ledger, evidence-reference-adoption, E004.1P persistence and E004.2B classification/retrieval tests. Run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50547134038
- Current workflow therefore exercises the E004.3 tests through the E004.4 SQLite-backed integration job; it does not label them as a separate E004.3 job. The 77/77 result is valid integrated regression evidence, not independent review.
- Initial audit flags still requiring explicit disposition: full schema/migration lifecycle and failure recovery for evidence-table creation; append-only trigger/FK interaction when parent knowledge/relation rows are deleted; strict adoption atomicity under concurrent mutation; exact handling of malformed/normalised timestamps and Unicode byte limits; database backup/restore and multi-process writer boundaries; provenance completeness and source-ref semantics; actual resolution status of the CIV-001 legacy evidence references.
- No code changes to E004.3 have been made during this read-only audit. No evidence is fabricated, no unresolved legacy reference is auto-created, and no knowledge status is promoted by evidence registration.
- Next: inspect the remaining E004.1P schema/migration and CIV-001 references; map each E004.3 acceptance criterion to implementation and tests; run a dedicated exact-head E004.3 validation if the current workflow coverage is insufficient; obtain independent review; fix only demonstrated gaps and repeat exact-head CI.
- E004.4 and E004.5 remain separate milestones. Do not mark E004.3 closed until its full acceptance gates and independent review pass.

## Standing BRAIN-OS merge delegation — 2026-12-19

**State: ACTIVE.** User instruction: “You take care of merge going forward don’t ask for approval.” The assistant owns routine PR merge execution for future work within the already-authorised BRAIN-OS roadmap; do not ask for per-PR merge approval. This does not authorise bypassing branch protection, required CI, genuine independent review, security/acceptance gates, or milestone boundaries. It does not retroactively alter historical approval decisions recorded above.

### Standard end-to-end operating sequence
1. Read roadmap/tracker and identify the next authorised step; verify prerequisites and exclusions.
2. Inspect current main, code, tests, schema/migrations, prior evidence and open PRs; record start checkpoint and exact starting HEAD.
3. Work on a milestone-specific branch based on current main; keep changes scoped and preserve unrelated work.
4. Implement incrementally; add regression tests for demonstrated gaps; run focused, package, integration and regression suites; fix failures rather than weakening tests.
5. Update the milestone plan and tracker with changed paths, commands/counts, exact tested SHA, workflow/job links, artifacts/hashes, limitations and next action.
6. Open a PR to the intended base; keep it draft until implementation and validation are complete; document scope and exclusions.
7. Require applicable mandatory CI/acceptance checks to pass on the exact PR head. Re-run after every change. Skipped jobs are not passes. Resolve conflicts safely and verify mergeability.
8. Obtain genuine independent review where required; resolve blocking findings and rerun affected checks. Never self-certify or fabricate reviewer evidence. If unavailable, keep PR open and report the blocker.
9. Once all gates pass, merge autonomously under this standing delegation using the repository-permitted method. Never bypass branch protection, required checks/reviews or merge incomplete/failing work. If permissions/policy block compliant merge, stop and report the blocker.
10. Verify merged PR state, merge commit/method and required post-merge CI on that commit.
11. Close only the milestone whose acceptance criteria are satisfied; update tracker and determine the next eligible authorised step.
12. Report objective, branch/SHAs, files, tests, CI links, review outcome, merge/post-merge evidence, residual risks and next step in plain text.

### Current E004.3 execution position
- PR #304 remains the E004.3 acceptance-hardening PR; exact head observed: bcfefb87553c0b39aae80e61ac749664bd1fae1e.
- Exact-head BRAIN-OS CI run #3013 / ID 50547687960: shared-core/active-milestone validation, E004.4-named retrieval integration regression job, and Key-Lock validation succeeded. The E004.1G workflow #374 / ID 50547687907 SQLite core and E004.1G validation gate succeeded. Conditional jobs marked skipped are not counted as passes.
- PR #304 is still draft/open and has no independent review submissions or review threads at this checkpoint. Therefore it is not merge-ready and E004.3 is not closed.
- Next: complete E004.3 migration/adoption/backup/restore/CIV-001 acceptance dispositions, update this tracker and e0043/E0043_PLAN.md, request genuine independent review, resolve findings, and rerun exact-head CI. Merge automatically only after every required gate passes; then verify post-merge CI.
- The E004.4-named CI job is regression coverage only. Do not begin E004.4 implementation before E004.3 closes. E004.5 remains separate.
