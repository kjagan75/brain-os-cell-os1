# E005 — Knowledge Improvement

**Status (2026-12-09):** E005.1 benchmark foundation is merged in PR #53; E005.2 append-only revision persistence is merged in PR #54. E005.3 remains unaccepted and unmerged (PRs #55, #63, #64, #65). The corrected three-arm development comparison on seeds 58000–58019 completed once in CI #48379370148 and passed all six frozen development gates. E005.3.7 independent review found a boundary-sensitivity miss on seed 58018 and configuration-contract defects. E005.3.8 makes the comparison-window and confirmation settings effective, adds deterministic boundary/state regressions, and passed canonical CI #48384435714. E005.3.9 independently reviewed the implementation: pass for a separately approved development-only efficacy evaluation; integration, merge and held-out acceptance remain blocked. Integration readiness remains **not approved**. No held-out candidate evaluation result is claimed.
**Active branch:** `e005-3.9-independent-implementation-review` (review documentation stacked on PR #67; unmerged).
**Canonical milestone:** E005 in `docs/EXPERIMENT_ROADMAP.md`.
**Architecture rule:** One shared BRAIN-OS cognitive system. E005 extends the existing knowledge, evidence, prediction, activation and memory lifecycle. It must not create a domain-specific intelligence engine, private application memory or a second knowledge graph.

## Current sprint tracker (2026-12-09)

| Sprint | Status | Evidence / next gate |
|---|---|---|
| S0 — Design and contract | Complete | Plan and append-only ADR accepted in PR #52 |
| S1 — E005.1 benchmark foundation | Accepted and merged | PR #53; 360 deterministic baseline episodes; CI #500 passed. This is baseline-control evidence only |
| S2 — E005.2 revision persistence | Accepted and merged | PR #54; merge commit `d5663ff`; CI #506 and post-merge #507 passed |
| S3 — E005.3 shared cognitive learning cycle | In progress (PRs #55, #63, #64 and E005.3.6 increment open/unmerged) | Shared E004 classification + E004.1P revision adapter; prediction/observation journal, evidence-gated SQLite revisions, bounded hypothesis comparison, verification selection, context-keyed detector routing and challenge-only detector telemetry. E005.3.6 three-arm comparison #48379370148 used 58000–58019 once (100 paired episodes / 300 detector runs). All six gates passed: stationary false challenges 0/20; transient false challenges 0/20; routed context mismatch false challenges 0/20; moderate-shift detection 20/20; return-to-baseline increase 19/20; return-to-baseline decrease 19/20. Candidate mean detection delay: moderate shift 9.6 steps vs prior confirmed 12.6; return-to-baseline decrease 7.21 vs 11.0. No learning policies, knowledge revisions or held-out acceptance were run. This remains development diagnostic evidence; E005 acceptance still requires the separate frozen held-out protocol. |
| S4 — E005.4 independent held-out evaluation | Not started | Freeze thresholds and held-out manifest before test run |
| S5 — E005.5 integration/release | Not started | Restart/reload, ingestion compatibility, active shared-core regression and Release Validation |

The E005.1 baseline report contains controls only. The E005.3 adapter is not yet accepted and must not be presented as a validated candidate. Baseline results must not be presented as BRAIN-OS cognitive-learning results.

## 1. Research question

Can BRAIN-OS detect that an existing belief has become unreliable, distinguish genuine contradiction from noise or a change in measurement context, compare competing explanations, seek discriminating evidence, and revise knowledge in a traceable way?

This experiment tests bounded knowledge improvement. Passing it is not evidence of general intelligence.

## 2. Architecture review and constraints

The current repository provides:
- **E004.2B `KnowledgeClassification`:** immutable `addRecord` / `addRelation`, typed knowledge, epistemic status, confidence, provenance and evidence references. It has no knowledge-record update/delete or revision API.
- **E004.1P `SqliteKnowledgeStore` + E005.2 revision repository:** durable shared `knowledge_records`, semantic relations, append-only revision events and current-belief heads. E005.2 supplies atomic multi-table belief revision without a second knowledge database.
- **P2 shared ingestion:** persists accepted knowledge in the same SQLite database and restores it into the shared E004.2B classification view. It is an ingestion lifecycle, not a belief-revision lifecycle.
- **E004.2A / CIV-001:** deterministic activation and evidence-gated retrieval, but no demonstrated autonomous contradiction-resolution or calibrated belief-revision capability.

E005.2 has now supplied the narrowly scoped append-only revision capability. E005.3 connects that capability to the shared cognitive lifecycle and must continue to consume and write the existing E004 knowledge records.

### Required design

1. **Keep E004.2B semantics unchanged.** Do not mutate or delete a knowledge record. A changed belief is a new E004.2B record with a new immutable ID.
2. **Add revision lineage in shared persistence.** Introduce an E005 revision repository using the same E004.1P SQLite database file and existing `knowledge_records` table. Add versioned E005 tables:
   - `knowledge_revision_events`: append-only events recording belief key, prior record ID, new record ID (nullable for challenge/refutation), event type, reason, trigger observation/evidence references, evaluator decision, confidence before/after and timestamp.
   - `knowledge_revision_heads`: one current-record pointer per stable belief key, updated transactionally with the event and new knowledge record.
3. **Atomicity.** One SQLite transaction must insert the new shared knowledge record (when applicable), append the revision event and advance the head. A failed transaction must leave all three unchanged. Never overwrite the source record.
4. **Bootstrap existing knowledge explicitly.** Register a pre-existing E004 record as the first version for a stable belief key. Reject attempts to bind the same belief key to a different initial record. Do not silently infer identity from similar text.
5. **Current-belief retrieval.** E005 retrieval must resolve the revision head before returning an active belief. Historical versions remain queryable for audit but are not returned as current merely because they remain in E004 storage.
6. **Evidence gate.** Reuse the A1.4 claim-level validator / shared P4 evidence gate when present. E005 must also support offline deterministic fixtures. No self-validation by an LLM, no promotion based solely on model-generated confidence, and no bypass of existing evidence rules.
7. **Activation integration.** Reuse the existing cognitive retrieval/activation path. The revision head selects the current knowledge version; it does not create a second activation graph.
8. **Compatibility.** Existing E004.2B, E004.1P, ingestion, CIV-001 and application APIs must continue to work. Any schema change must be versioned and migration-tested.

## 3. Core learning cycle

1. **Retrieve:** Load current belief versions from the shared revision heads, plus provenance, evidence, lineage and relevant prior predictions.
2. **Predict:** Store a prediction, target, confidence, context and evaluation deadline before revealing the observation.
3. **Observe:** Receive an observation with source, timestamp, context and integrity metadata.
4. **Detect:** Identify prediction error, contradiction, stale evidence, distribution shift or a possible measurement-definition mismatch.
5. **Generate alternatives:** Compare a bounded candidate set: retain current belief, revise it, scope it to a context, split a conflated claim, or remain unresolved.
6. **Select verification:** Choose a discriminating check using expected information gain or a deterministic disagreement score. Copies/syndications of one source do not count as independent evidence.
7. **Evaluate:** Apply source independence, authenticity, integrity, relevance, freshness, contradiction and confidence gates. Weak or conflicting evidence must not become validated knowledge.
8. **Revise:** Append a revision event and, only when justified, a new immutable knowledge version. Challenge, reaffirm, supersede, refute and context-split outcomes must remain distinguishable. Preserve unresolved states.
9. **Measure:** Score prediction quality, calibration, decision quality, correction quality, false confidence and regressions against controls.

## 4. First bounded benchmark (E005.1)

Use a deterministic, reproducible benchmark before connecting live external sources.

### Knowledge scenarios

- **Stationary:** A previously supported relationship remains valid with observation noise.
- **Contradiction:** A reliable new observation conflicts with the stored belief.
- **Distribution shift:** The environment changes and the old relationship is no longer predictive.
- **Transient noise:** One or a small number of anomalous observations occur, but the underlying relationship is unchanged.
- **Misleading evidence:** A plausible but low-quality or dependent source supports an incorrect alternative.
- **Context/definition mismatch:** Two values appear inconsistent but refer to different measures or contexts; preserve both scoped claims rather than falsely refuting either.

Use held-out seeds and hidden scenario parameters. Keep scenario generation and scoring independent from the learner implementation. The learner must not receive hidden scenario labels.

## 5. Baselines

Compare the same episodes against:
- **No-update:** retain the original belief regardless of observations.
- **Naive overwrite:** replace the current belief with the latest observation.
- **Majority/recency:** use a predeclared vote or recency rule without evidence lineage.
- **BRAIN-OS E005:** shared cognitive lifecycle with prediction records, competing hypotheses, verification selection, evidence gating and append-only revision history.

All methods receive the same observations and evaluation budget.

## 6. Metrics

Report per scenario and in aggregate:
- Held-out prediction loss and prediction accuracy, as appropriate.
- Brier score for probabilistic predictions, reliability bins and sample counts.
- Decision utility under a predeclared cost matrix.
- Correction precision and recall for genuinely invalidated beliefs.
- False-revision rate on stationary and transient-noise episodes.
- False-confidence rate: high-confidence conclusions that are wrong or insufficiently supported.
- Regression rate: revisions that turn a previously correct decision into an incorrect decision against evaluator truth at the revision index; report revision denominator and count.
- Detection delay and verification-step cost.
- Evidence quality: independent source lineages, freshness, integrity and contradiction handling.
- Audit completeness: every revision links to the prior version, triggering observation, evidence decision and reason.

Do not collapse these into one score. Publish raw counts, denominators, scenario-level results and episode-level descriptive confidence intervals. E005.3 must additionally calculate paired confidence intervals for policy differences.

## 7. Pre-registered acceptance gates

Freeze the scenario generator, seeds, scoring code, baselines and thresholds in the experiment manifest before the final held-out run. Do not tune thresholds after viewing held-out results.

The E005 candidate is accepted only if:
1. BRAIN-OS improves held-out prediction loss and decision utility over both no-update and naive-overwrite controls on combined contradiction and distribution-shift conditions; paired 95% confidence intervals for improvements exclude zero.
2. It reduces false revisions versus naive overwrite on stationary and transient-noise conditions, with paired confidence intervals reported.
3. Misleading/dependent evidence is not promoted as independent validation; insufficient evidence remains explicitly unresolved.
4. Context-distinct claims remain separately scoped in the definition-mismatch condition.
5. Every accepted revision has complete provenance and append-only lineage; restart/reload preserves revision history and current-head resolution.
6. Calibration, false-confidence and regression rates are reported; there is no hidden-label or test-set leakage.
7. Dedicated tests, the active shared-core regression suite and configured BRAIN-OS CI pass.

Minimum practical effect sizes, maximum false-revision rate and maximum regression rate must be frozen in the manifest before held-out evaluation.

## 8. Agile delivery plan

Deliver in small reviewable increments. Each sprint ends with a demonstrable artifact, automated tests and a short evidence report. No sprint merges unvalidated behavior into `main`.

| Sprint | Scope | Deliverables | Exit gate |
|---|---|---|---|
| **S0 — Design and contract** | Confirm architecture, revision event schema, repository contract, benchmark protocol and acceptance thresholds | This plan; E005 architecture decision record; benchmark manifest template; API contract | Design review confirms same SQLite knowledge store, append-only lineage, explicit current-head resolution and no parallel engine |
| **S1 — E005.1 benchmark** | Build deterministic scenario generator, hidden held-out configurations, baseline runners and metric calculations | Reproducible benchmark package; frozen training/validation/test split; baseline report | Generator reproducible; hidden labels isolated; metrics verified against hand-calculated fixtures |
| **S2 — E005.2 revision persistence** | Implement shared-store revision repository, migration, bootstrap, append-only events and atomic head updates | Revision repository; schema migration; restart/recovery and failure-atomicity tests | New version + event + head are atomic; old records immutable; existing root tests pass |
| **S3 — E005.3 shared cognitive learning cycle** | Integrate prediction-before-observation, evidence-gated revisions, deterministic information-gain check selection and candidate benchmark adapter | Shared lifecycle adapter; SQLite revision trace; training/validation report; deterministic selector tests | No unsupported promotion; context isolation; held-out data untouched; no domain-specific engine. Remaining: full integration review and validation; executable verification action and prediction journal/hypothesis comparison implemented |
| **S4 — E005.4 independent evaluation** | Freeze thresholds and manifest, then run held-out, shift, noise, misleading-source and context-mismatch tests against all baselines | Frozen manifest; raw run data; paired intervals; per-scenario metrics; error analysis | All pre-registered metrics reported; no test leakage; acceptance decision explicit |
| **S5 — E005.5 integration and release** | Restart/reload, ingestion compatibility and active shared-core regression; run Release Validation | Integration report; limitations; release-readiness evidence; roadmap status update | Root regression and Release Validation pass; merge only after review and user approval |

### Working cadence

- One sprint is one reviewable PR (split only when a dependency genuinely requires it).
- PRs state scope, architecture impact, tests, observed results, limitations and next dependency.
- Keep exactly three automated workflows: BRAIN-OS CI, BRAIN-OS Release Validation and BRAIN-OS Monitor. Legacy workflows are retained as manual-only and must not run automatically for E005.
- BRAIN-OS CI runs E005 plus only the shared-core persistence, activation, classification, CIV and ingestion regression needed by the active milestone. It excludes old standalone experiments and application-specific workflows.
- Thirukkural, coding applications and all application-specific validation remain deferred; they are not E005.1 or E005 acceptance gates.
- A1.3/A1.4/A1.5 and live Brave research are deferred and are not E005 dependencies.
- Do not merge implementation PRs merely because unit tests pass; require integration and regression evidence at the relevant gate.

## 9. Explicit non-goals

No separate research/reasoning/learning engine, no application-specific knowledge store, no autonomous live-web dependency, no LLM as source of truth, no silent mutation of E004 records, no production data, no proprietary employer code and no consequential autonomous actions.

## 10. Honest completion statement

E005 completion means BRAIN-OS demonstrates measurable, repeatable improvement in this bounded benchmark while preserving evidence integrity and revision history. It does not prove open-ended reasoning, general intelligence, consciousness or AGI.


## P0 observation retry and persistence recovery (2026-12-09)

- The benchmark adapter now retains its pending prediction if the shared learning cycle throws before accepting the observation. It removes the prediction only after the cycle returns successfully.
- Regression test injects a transient observation-journal write failure, retries the same observation, verifies exactly one durable observation entry, and verifies a subsequent duplicate attempt is rejected.
- Persistence recovery remains a separate acceptance gate: verify the exact PR head with the shared-core suite, including injected revision transaction rollback, fresh adapter reconstruction, SQLite close/reopen, and fresh-process recovery. A passing retry test alone does not establish restart acceptance.
- Forecasting now maintains one persisted exponential-moving estimate per context. Only accepted independent, verified observations meeting the quality threshold update it; the learning rate is explicitly configured as `predictionLearningRate: 0.25`. The estimate is restored from the append-only observation journal after reconstruction. The independent contradiction window and atomic revision gate remain separate. The benchmark revision list records every committed revision using the stored pre-revision probability, not merely revisions that change the forecast's binary decision. The original prior is retained in revision metadata so repeated revisions do not double-count already incorporated observations.
- This is a development change, not an acceptance claim. Re-run the complete training/validation benchmark and review distribution-shift and context-definition-mismatch metrics before freezing E005.4.


## Adaptive forecast development results (2026-12-09)

**Source:** BRAIN-OS CI #618, commit `93d7a53067677cca0d16066464c3a82d171de2ab`; E005.3 development report artifact. 20 validation episodes per scenario. This is development/validation evidence only; held-out seeds 30000–30019 were not read or executed.

The adapter-recovery gap is covered by a test that reconstructs the candidate after SQLite close/reopen, resumes an outstanding prediction, then reconstructs again with no outstanding prediction and reuses the existing persisted belief without duplicate bootstrap.

Forecasting now maintains one persisted exponential-moving estimate per context. The update rate is `predictionLearningRate: 0.25`; only accepted independent, verified, quality-qualified observations update it. The separate evidence/contradiction gate still governs immutable knowledge revision. The benchmark records every committed revision using the stored pre-revision probability.

| Validation scenario | BRAIN-OS | Majority/recency | Paired candidate-minus-baseline result |
|---|---:|---:|---|
| Distribution shift — expected Brier ↓ | 0.1920 | 0.1936 | -0.00158; 95% CI [-0.00285, -0.00032] |
| Distribution shift — utility ↑ | 0.4363 | 0.4402 | -0.00383; 95% CI [-0.01039, +0.00272] |
| Distribution shift — false revision rate ↓ | 33.83% | 35.06% | Lower for BRAIN-OS |
| Distribution shift — detection delay ↓ | 4.0 | 4.6 | Faster for BRAIN-OS |
| Context mismatch — expected Brier ↓ | 0.1096 | 0.1104 | -0.00084; 95% CI [-0.00156, -0.00013] |
| Context mismatch — utility ↑ | 0.7587 | 0.7600 | -0.00133; 95% CI [-0.00594, +0.00327] |
| Context mismatch — false revision rate ↓ | 3.33% | 6.67% | Lower for BRAIN-OS |

Interpretation:
- Distribution-shift Brier improvement over majority/recency is statistically clear on this validation split; utility difference is small and its paired interval includes zero. Detection is faster and false revisions are slightly lower.
- Context-mismatch Brier is better; utility is effectively at parity with majority/recency on this validation split, with the paired interval including zero. False revisions are lower.
- These results improve the two targeted weaknesses, but they do not prove general robustness. Reliable-contradiction Brier also remains a metric to monitor even though utility improved.

**Decision:** retain the adaptive forecast implementation as the current development candidate. Do not mark E005.3 accepted and do not inspect/tune against held-out seeds. Next gate is to freeze the candidate/configuration and E005.4 protocol, then run the independent held-out evaluation once.


## E005.4 pre-registration freeze (2026-12-09)

**Candidate frozen:** E005.3 implementation code commit `93d7a53067677cca0d16066464c3a82d171de2ab`; evaluation documentation/source anchor `95083162d1ef62926f27b479ab1235d6a373c277`. The only later changes in the E005.4 branch are the acceptance manifest, evaluator, workflow wiring and this documentation; no candidate implementation or learning-parameter changes are permitted.

**Frozen configuration:** `minimumIndependentEvidence=4`, `minimumContradictions=3`, `priorWeight=1`, `predictionLearningRate=0.25`, `minimumQuality=0.8`. The exact `candidate-development.json` SHA-256 is recorded in `e005/bench/heldout-acceptance-manifest.json`.

**Frozen protocol:** 20 held-out seeds (30000–30019) × six pre-existing scenarios × 60 observations per episode; candidate plus no-update, naive-overwrite and majority/recency controls; all policies receive identical public observations. Candidate sees no scenario labels, evaluator truth, future change points or scoring data. The scorer alone receives evaluator truth. Unit of analysis is a complete episode; candidate/control comparisons are paired by scenario and seed. Report two-sided 95% normal-approximation intervals over paired episode differences. One run only; no interim peeking, tuning, seed replacement or rerun.

**Frozen acceptance gates:** in the combined reliable-contradiction and distribution-shift conditions, against both no-update and naive-overwrite, candidate-minus-control expected Brier must be <= -0.005 with CI upper bound < 0, and expected decision utility must be >= +0.02 with CI lower bound > 0. Stationary and transient-noise false-revision rates must each be <= 5%, and candidate-minus-naive false-revision rate must be <= -5 percentage points with CI upper bound < 0. Misleading/dependent evidence must cause zero candidate revisions. Context-mismatch false-revision rate must be <= 5%. Aggregate candidate regression rate must be <= 5%. All 7,200 candidate observation events must have complete journal audit fields. All six scenarios and all 20 seeds must complete for every policy with raw results retained. Full thresholds and calculation details are authoritative in the frozen manifest.

**Execution control:** The held-out evaluator is wired to run once on the dedicated E005.4 PR branch. Its report artifact is retained even if an acceptance gate fails. A failed gate is a valid result, not permission to tune or rerun. No E005.3 acceptance or merge decision is implied by CI success alone.


## E005.4 held-out results — executed once (2026-12-09)

**Decision: NOT ACCEPTED.** The frozen candidate was evaluated once; no held-out seed was reused, no parameter was tuned, and no rerun is authorized or claimed.

**Run evidence:** BRAIN-OS CI #621, run `48285195427`, PR head `9aae639a55aa1ffb0782d557369a7b2a851fb403`. The candidate implementation remained pinned to `93d7a53067677cca0d16066464c3a82d171de2ab`; configuration SHA-256 matched the frozen manifest. All 29 shared-core tests passed. The evaluator completed 480 policy/episode runs (six scenarios × 20 held-out seeds × four policies). Its raw report and summary were retained as artifact `16273831989` (artifact digest `sha256:3ce0bc29861d076222ede6c19d339a283a8f34482f785e3e9340b7495c4c747d`). CI failed because acceptance gates failed, not because the evaluator crashed.

### Confirmatory comparisons

Paired differences are candidate minus baseline; negative Brier and positive utility favour BRAIN-OS.

| Combined reliable-contradiction + distribution-shift | Expected Brier difference (95% CI) | Expected utility difference (95% CI) | Gate |
|---|---:|---:|---|
| vs no-update (n=40) | -0.20089 [-0.22714, -0.17464] | +0.45700 [+0.37641, +0.53759] | Pass |
| vs naive-overwrite (n=40) | -0.08664 [-0.09936, -0.07393] | +0.07383 [+0.05555, +0.09211] | Pass |
| vs majority/recency (n=40; descriptive) | -0.00347 [-0.00456, -0.00237] | +0.00900 [+0.00303, +0.01497] | Better on both metrics; not an acceptance gate |

### Scenario and safety gates

| Gate | Held-out result | Decision |
|---|---|---|
| Stationary false revisions | 5.0%; candidate-minus-naive -0.45311, 95% CI [-0.51937, -0.38685] | Pass (at the 5% ceiling) |
| Transient-noise false revisions | 5.0%; candidate-minus-naive -0.45298, 95% CI [-0.51901, -0.38695] | Pass (at the 5% ceiling) |
| Misleading/dependent evidence | 2 committed revisions in seed 30017 (indices 27 and 46) | **Fail** |
| Context mismatch false revisions | 2.5% | Pass |
| Aggregate revision regression | 30 / 108 = 27.78%, against a 5% maximum; 23 of the 30 regressions occurred in distribution-shift episodes | **Fail** |
| Audit completeness | All reported trace entries had required fields, but the evaluator summed cumulative per-episode traces (396,360 reported vs 7,200 expected). The shared journal reader defaults to the first 10,000 events; with prediction + observation events, this truncates long-run reconstructed traces. | **Fail / measurement not valid** |

The two revisions in the misleading-dependent-evidence scenario occurred at indices 27 and 46; the deliberately low-quality/unverified block is indices 30–44. The current report does not establish that either revision directly promoted one of those low-quality observations. Nevertheless, the pre-registered zero-revision gate was not met.

### Interpretation and next work

The candidate clearly beats no-update and naive-overwrite on the combined change conditions, and it narrowly improves on majority/recency on both Brier and utility. It also meets the stationary, transient-noise and context-mismatch thresholds. Those gains do not compensate for the high revision-regression rate or the misleading-scenario gate failure.

The audit result exposed an evaluation/recovery limitation: the cycle reconstructs its trace using `listLearningJournal()` with the default 10,000-event limit, while this experiment creates more than 10,000 prediction/observation journal events. The evaluator then sums cumulative snapshots as if they were per-episode counts. The reported 396,360 is therefore not a valid unique-event count. Before any future acceptance work, journal replay must be paginated or scoped by belief key, and audit accounting must count unique event IDs exactly once. This finding does not authorize another run on seeds 30000–30019.

**Disposition:** E005.3 remains unaccepted; PR #55 stays draft/open/unmerged. Do not tune against, replace, or rerun this held-out set. Next work is a separate corrective increment addressing revision regressions under distribution shift, the misleading-evidence outcome, and bounded/paginated journal recovery. A new independent evaluation requires a new pre-registered held-out set and explicit approval.


## E005 corrective implementation — journal recovery and revision safety (2026-12-09)

This corrective increment is isolated in PR #57 and does not rewrite the E005.4 one-shot result or alter PR #55's historical candidate.

### Root causes addressed

1. **Journal truncation:** `listLearningJournal()` used a 10,000-row default with no continuation cursor. A reconstructed cycle silently restored only the first page.
2. **Cross-episode restoration:** the benchmark reused one SQLite repository across episodes, while each candidate cycle restored the entire database journal. This caused old episode traces to be counted again and could restore unrelated pending predictions.
3. **Revision oscillation:** one contradictory observation immediately challenged a belief, and the same rolling window could revise it. Later 3-of-4 samples could reverse the revision; the original pre-revision prior was also reused instead of the current probability.
4. **Stale evidence across interruptions:** unresolved low-quality, unverified, dependent, context-mismatched or stale observations did not clear the pending evidence window. Older evidence could therefore be combined with observations after a long interruption.

### Corrective changes

- Add keyset pagination using the immutable journal `sequence` value (`afterSequence`) and optional exact belief-key or belief-key-prefix scoping. Preserve the existing array-returning API and 100,000 maximum explicit query limit.
- Restore journal history in 10,000-row pages; recovery fails closed if a page cursor does not advance.
- Scope benchmark cycle restoration to `e005:<episode-namespace>:`, preventing cross-episode trace and prediction recovery.
- Make the first contradictory observation challenge-only. The first revision requires one fresh, non-overlapping independent confirmation window; each subsequent reversal requires two fresh, non-overlapping windows, each meeting the configured contradiction threshold. Failed windows are discarded rather than rolled forward.
- Clear pending evidence on rejected or stale observations and after challenge, reaffirmation, revision or a failed confirmation window.
- Calculate each new revision from the current belief probability, not the original probability from before earlier revisions.
- Add regression tests for pagination beyond 10,000 events, namespace isolation, interrupted/unverified evidence, revision oscillation and restart recovery of partially completed confirmation windows.

### Corrective validation status

PR #57 is draft/open/unmerged. CI is pending; no claim of passing tests or acceptance is made yet. The historical held-out seeds 30000–30019 remain closed and are not reused. The corrective branch runs ordinary regression and development validation only; it does not run a held-out evaluation.

### Proposed next acceptance protocol — not frozen and not executed

The proposal is stored in `e005/bench/e005.4-corrective-evaluation-proposal.json`.

- **Proposed independent seeds:** 40000–40099 (100 per scenario), disjoint from the previously used training (10000–10019), validation (20000–20019) and closed held-out (30000–30019) ranges.
- **Scope:** six existing scenarios × 100 seeds × 60 observations × four policies = 2,400 policy-episodes and 36,000 candidate observation events.
- **Controls:** no-update, naive-overwrite and majority/recency; paired by identical scenario and seed.
- **Statistics:** two-sided 95% Student-t intervals for paired continuous-metric differences; one-sided 95% Wilson upper bounds for revision-rate gates; intersection-union decision requiring every confirmatory gate to pass.
- **Revision gate:** every revision requires two fresh, non-overlapping confirmation windows after a challenge; each window must independently meet the minimum contradiction threshold. Inconclusive pairs are discarded.
- **New safety gates:** misleading/dependent-evidence revisions = 0; distribution-shift revision regression <=5%; no post-shift reversion after the first correct shift revision; stationary/transient/context-mismatch false-revision rates <=5%; every revision must cite only independent, verified, quality-qualified evidence.
- **Persistence gates:** exactly 60 unique observation journal events per episode, 100% complete audit fields, gap-free pagination and restart recovery tests.

This is a proposal only. The source commit and configuration hash must be pinned after corrective CI passes, the proposal must be frozen and hashed, and explicit user approval is required before executing seeds 40000–40099 once. No evaluation has been started or authorized by this proposal.


### Corrective CI and development validation — 2026-12-09

**CI:** BRAIN-OS CI #629 passed on corrective source commit `fafa1386b5868fc63d4fa69befb09b433638d7e6`. The active shared-core regression suite passed, the E005.1 baseline benchmark passed, and the E005.3 development benchmark completed. [Run #629](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48295808082).

**Development report artifact:** `e005.3-development-report`, artifact ID `16279604078`, SHA-256 `8b0df9509e3394e873d6061d89a5c7d4da606a77c1a1c18f5e233b838cc14ede`. It used 20 validation episodes per scenario (seeds 20000–20019); held-out seeds were not read or executed.

| Validation scenario | Expected Brier | Expected utility | False revision rate | Regression rate | Revisions / episode | Audit completeness |
|---|---:|---:|---:|---:|---:|---:|
| Stationary noise | 0.1034 | 0.7960 | 0% | 0% | 0 | 100% |
| Reliable contradiction | 0.1271 | 0.7107 | 0% | 0% | 1 | 100% |
| Distribution shift | 0.1920 | 0.4363 | 0% | 0% | 1 | 100% |
| Transient noise | 0.1033 | 0.7973 | 0% | 0% | 0 | 100% |
| Misleading/dependent evidence | 0.1036 | 0.7960 | 0% | 0% | 0 | 100% |
| Context-definition mismatch | 0.1096 | 0.7587 | 0% | 0% | 1 | 100% |

These are development/validation results only, not held-out acceptance evidence. The 20-episode validation split is too small to establish rare-event safety rates or general robustness. The results are encouraging: the targeted distribution-shift and misleading-evidence regressions did not reproduce on this split, and audit completeness is now 100% with episode-scoped recovery. Independent held-out evaluation remains unexecuted.

**Current candidate pin:** `fafa1386b5868fc63d4fa69befb09b433638d7e6`; configuration SHA-256 remains `759587dd1bba881eeb62f220b393ecf7a9d9f8a73b3ebf556517a00c2f7484a2`. The proposed 40000–40099 seed range is documented but not frozen or executed. A separate approval is required before one-shot evaluation.


**Final corrective CI confirmation:** After adding the sustained-reversal regression test, BRAIN-OS CI #633 passed on branch head `1f7b2db8d9bc31f109f372cb6ef9238f891f2fb8`. The first attempt encountered a transient failure in the existing two-process SQLite writer test; rerunning the failed job passed the complete workflow. The candidate implementation itself remains pinned to `fafa1386b5868fc63d4fa69befb09b433638d7e6`; the later `1f7b2db` change adds regression-test coverage. [CI #633](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48296268570).


**Revision-gate refinement before any new held-out run:** The first contradictory observation only challenges the belief. A first revision requires one fresh, non-overlapping confirmation window. After a revision, a later reversal requires two fresh, non-overlapping windows, each independently meeting the configured 3-of-4 contradiction threshold. Failed windows are discarded; evidence is not slid into overlapping windows. This balances adaptation speed after a genuine distribution shift with stronger protection against oscillation. The proposal manifest records this rule. Candidate source used by the latest development report is pinned to `ff869188915e08839d154d6e11085766740f172b`. No held-out evaluation has been run.


**Latest corrective validation:** BRAIN-OS CI #644 passed on source `ff869188915e08839d154d6e11085766740f172b`; all shared-core tests, baseline benchmark and development benchmark passed. [CI #644](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48297872548). Development artifact `16280227279` (SHA-256 `d7a356a4f6b687c99558e0d90dad113c0d2f88d657968417ddff13abc3f548af`) reports 20 validation episodes per scenario: zero false revisions/regressions in stationary, transient, misleading and distribution-shift scenarios; one correct revision per episode in reliable contradiction, distribution shift and context mismatch; 100% audit completeness. These are development results only, not held-out acceptance.


---

## Authoritative current status — E005 corrective protocol freeze (2026-12-09)

This section supersedes earlier status statements in this document where they conflict with the latest corrective PR and frozen manifest.

- **PR #55:** draft/open/unmerged; the original E005.4 failure record and seeds 30000–30019 remain immutable.
- **PR #57:** draft/open/unmerged; corrective implementation. Latest PR head is `0296987d67afeab4aadffb343a79b9221656e445`. BRAIN-OS CI #645 passed on this head.
- **Candidate implementation pin:** `ff869188915e08839d154d6e11085766740f172b`.
- **Development-only evidence:** CI #644/#645 passed; the 20-episode-per-scenario development report is not independent acceptance evidence.
- **Corrective revision gate:** the first contradictory observation only challenges. The first revision requires one fresh, non-overlapping independent confirmation window. Each subsequent reversal requires two consecutive fresh, non-overlapping windows, each independently meeting the configured contradiction threshold. Inconclusive windows are discarded; rejected/stale observations clear pending evidence.
- **Frozen E005.4 corrective protocol:** `e005/bench/e005.4-corrective-evaluation-frozen.json`.
- **Manifest SHA-256:** `fd7d91e91f28af673596c6b730e0db157417fb044bafac341f4db6d07ec500ed`.
- **Pinned configuration:** `e005/bench/candidate-development.json`, SHA-256 `759587dd1bba881eeb62f220b393ecf7a9d9f8a73b3ebf556517a00c2f7484a2`.
- **Proposed independent held-out set:** seeds 40000–40099; six scenarios; four policies; 2,400 policy-episodes. Seeds 30000–30019 are closed and must never be reused.
- **Execution gate:** `executionAllowed=false`. The protocol is frozen, but the one-shot held-out evaluation has **not** been authorized or run. Explicit user approval is still required before execution.

**Next gate:** obtain explicit approval for the one-shot evaluation on seeds 40000–40099. Do not tune, peek, replace seeds, or rerun after execution begins. A failed acceptance gate is a valid result, not permission to rerun.


## E005.4 one-shot evaluation authorization — 2026-12-09

**User approval received:** one execution only, seeds 40000–40099, six frozen scenarios and four policies; no tuning, interim peeking, seed replacement, stopping or rerun. Approval record: `e005/bench/e005.4-corrective-evaluation-authorization.json`.

**Execution status: BLOCKED BEFORE START.** The current `e005/bench/run-heldout-evaluation.mjs` still consumes the legacy `heldout-acceptance-manifest.json`, which pins the retired 30000–30019 range and old candidate. It also uses the older interval implementation rather than the frozen Student-t paired intervals and Wilson rate bounds. The current BRAIN-OS CI workflow runs only baseline and development validation; it does not dispatch the corrective held-out evaluation. No available GitHub action in this session can dispatch a workflow.

No seeds 40000–40099 have been accessed, and the one-shot run has not started. Before execution, implement a new evaluator that reads the frozen corrective manifest, implement the specified Student-t/Wilson calculations and safety gates, test it only with non-held-out validation seeds, pin the evaluator source, and provide a controlled one-shot workflow. Preserve the frozen manifest and its hash; record any evaluator implementation pin in a separate immutable execution record. Then execute the already-approved run once.


---

## E005.4 evaluator implementation and final pre-run gate — 2026-12-09

This section supersedes earlier E005.4 execution-status notes above.

- **User authorization:** explicitly received for exactly one run on seeds 40000–40099, with no tuning, interim peeking, stopping, seed replacement or rerun. Authorization record: `e005/bench/e005.4-corrective-evaluation-authorization.json`.
- **Correct frozen-manifest SHA-256:** `fd7d91e91f28af673596c6b730e0db157417fb044bafac341f4db6d07ec500ed`. This corrects the earlier incorrectly calculated digest; the frozen protocol contents and seed range are unchanged.
- **Candidate implementation pin:** `ff869188915e08839d154d6e11085766740f172b`.
- **Evaluator source pin:** `cb1ac8a8111f3207d88a2daad3b58a845eeea4f4`. Candidate implementation files were verified unchanged between the candidate pin and evaluator pin.
- **Configuration SHA-256:** `759587dd1bba881eeb62f220b393ecf7a9d9f8a73b3ebf556517a00c2f7484a2`.
- **Evaluator:** `e005/bench/run-e0054-corrective-evaluation.mjs`. It reads the frozen manifest, uses paired Student-t confidence intervals and one-sided Wilson upper bounds, audits complete journal IDs and revision provenance, reports region-a/region-b outcomes, checks all expected policy episodes, and does not pass scenario labels or seed labels into the candidate.
- **Validation-only CI:** BRAIN-OS CI run [#673](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48311799084) passed on evaluator pin `cb1ac8a8111f3207d88a2daad3b58a845eeea4f4`.
- **Validation data:** only previously used seeds 20000–20019; 480 policy-episode runs; 7,200 candidate observations; 7,200/7,200 complete audit records; unique journal event IDs; zero revision-provenance failures; all expected policy runs present. These are evaluator validation checks, not independent acceptance evidence. The 20-episode Wilson upper bounds are not used to make an acceptance decision.
- **One-shot workflow:** `.github/workflows/e0054-one-shot.yml` is guarded by a unique trigger-file commit, source/configuration pins, a duplicate-trigger check, and a requirement that BRAIN-OS CI pass on the exact trigger commit.
- **Current execution state:** approved-ready, but not started. No seed in 40000–40099 has been accessed. The next action is to create the one-time trigger record; that commit will start the approved evaluation automatically. Do not edit the trigger record or rerun after it starts.


---

## E005.4 one-shot result — completed once, acceptance failed (2026-12-09)

- **Run:** [GitHub Actions run 48312495492](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48312495492), attempt 1.
- **Full raw report artifact:** [E005.4 held-out evidence](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48312495492/artifacts/16291366275).
- **Report SHA-256:** `6b2d53ba83575e0f2990c8b7355d57661a19abd232d6258befd03ba71629f729`.
- **Result summary:** `e005/bench/e005.4-corrective-evaluation-result.json`.
- **Coverage:** 2,400 policy-episode runs; six scenarios; 100 seeds per scenario; four policies. Candidate audit contained 36,000/36,000 complete observation events, unique journal event IDs, zero provenance failures, and all expected policy runs.
- **Efficacy:** all three comparisons passed (no-update, naive-overwrite and majority-recency).
- **Other safety gates:** stationary noise, transient noise, misleading/dependent evidence, context mismatch and revision provenance passed.
- **Failed gate — distribution shift:** 3 regression events across 105 committed revisions (2.86%); three of 100 episodes had a regression, with one-sided Wilson upper bound 7.271% against a 5% maximum; post-shift reversion count was 3 against a maximum of zero. The affected seeds are retained in the raw report and result summary.
- **Acceptance decision:** `overallPass=false`. The corrective candidate is **not accepted** for E005.3/E005.4.
- **No rerun:** the one-shot run completed exactly once. Seeds 40000–40099 are permanently closed and must not be used for tuning, validation, replacement, or another acceptance attempt. The original 30000–30019 set remains closed as well.

**Next planning gate:** do not tune this candidate against the held-out results. If development continues, define a new candidate cycle using separate development data, then freeze a new protocol and a completely untouched acceptance seed range before any new run. This next candidate cycle has not started. PR #55 and PR #57 remain draft/open/unmerged.


---

## E005.3.1 distribution-shift safety remediation — development only

**Status: implementation in progress; no acceptance run authorized or scheduled.**

- The E005.4 acceptance result is final for candidate `ff869188915e08839d154d6e11085766740f172b`: failed distribution-shift safety; see `e005/bench/e005.4-distribution-shift-postmortem.md`.
- The failed held-out ranges `30000–30019` and `40000–40099` are permanently closed.
- New development branch: `e005-3-distribution-shift-safety-v2`.
- Candidate change: preserve the first revision's one-window gate; require three consecutive non-overlapping evidence windows for subsequent reversals. Each window independently requires at least three contradictions among four independent observations.
- Added a unit test that rejects a noisy two-window reversal and still permits a sustained genuine reversal after three windows.
- New development-only seed range: `50000–50099`; it is not eligible for future acceptance.
- CI now runs the new candidate only in development mode and retains a separate development report. The frozen E005.4 manifest, candidate pin, authorization, result and raw evidence are not changed.
- Next gate: run shared-core tests and the six-scenario development benchmark on seeds `50000–50099`; review false-revision, distribution-shift regression, genuine-reversal detection delay, provenance, journal recovery and audit completeness. If this candidate is inadequate, revise only using development data.
- Any future acceptance attempt requires a new candidate, a new frozen protocol/evaluator, a completely untouched acceptance seed range, and explicit user approval. No acceptance run is authorized by this development branch.


### E005.3.1 development finding and E005.3.2 follow-up

- E005.3.1 CI run [48315758043](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48315758043) passed the shared-core suite and completed 2,400 policy-episode runs on development seeds 50000–50099.
- Three-window subsequent-reversal control removed post-shift reversions in this sample; distribution-shift safety metrics passed (one regression episode, Wilson upper bound 4.36%, zero post-shift reversion count).
- The first-revision gate remained too permissive in this development sample: two false-revision episodes in stationary and transient-noise scenarios, and three committed revisions across two misleading-evidence episodes. The corresponding episode Wilson upper bound was 5.86%, so those development gates failed. The same two seeds, 50061 and 50076, account for the false first revisions across the affected scenarios.
- Development seeds 50000–50099 are now consumed and permanently designated development-only; they cannot be used for future acceptance.
- E005.3.2 tightens the first-revision gate to four contradictory observations out of four, while retaining three subsequent non-overlapping windows with at least three contradictions each.
- E005.3.2 uses a separate fresh development-only range, 51000–51099. It is not an acceptance range. No future acceptance run is authorized.
- Next gate: complete shared-core tests and the six-scenario E005.3.2 development benchmark; assess stationary/transient/misleading false revisions alongside reliable-contradiction and moderate distribution-shift detection delay. Do not select an acceptance set until a candidate is stable on separate development data.


### E005.3.2 development finding and E005.3.3 sensitivity follow-up

- E005.3.2 CI run [48316876054](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48316876054) passed shared-core tests and all frozen E005.4-style development safety/efficacy checks on seeds 51000–51099.
- Three-window subsequent-reversal control had zero post-shift reversions; stationary, transient, misleading-evidence, context, provenance, audit and completeness checks all passed.
- However, the first-revision 4-of-4 rule detected only 78/100 moderate distribution shifts (78% correction recall; mean detection delay 10.38 among detected episodes). The existing efficacy gates passed, but this sensitivity was judged too weak for the intended learning capability.
- Seeds 51000–51099 are consumed development-only data and cannot be used for future acceptance.
- E005.3.3 introduces a separate first-revision window of eight observations, requiring at least six contradictions. Subsequent reversals retain three fresh non-overlapping four-observation windows with at least three contradictions each.
- A development-only minimum correction-recall gate of 90% is added for reliable contradiction and moderate distribution shift. This gate is not part of the old frozen E005.4 protocol and will need to be explicitly included in any new future acceptance protocol.
- E005.3.3 uses fresh development-only seeds 52000–52099. No acceptance run is authorized.


---

## E005.3.4 — sequential change detection separated from knowledge revision (2026-12-09)

**Status: approved for development; implementation branch `e005-3-sequential-drift-challenge`; no merge or acceptance run.**

### Why this increment exists

The one-shot E005.4 acceptance run failed distribution-shift safety: three post-shift reversions in 100 episodes, with the Wilson upper bound above the 5% limit. E005.3.3 development then achieved zero post-shift reversions, but only 84/100 moderate shifts were detected (84% recall), below its 90% development target. The remaining limitation is not solved safely by simply lowering contradiction thresholds.

### Revised learning architecture

Keep one shared cognitive learning lifecycle and one SQLite journal. Separate the lifecycle into two coupled but distinct decisions:

1. **Forecast learning:** update the per-context prediction estimate from accepted observations; score prediction errors continuously.
2. **Change detection:** use a lightweight sequential detector (Page-Hinkley/CUSUM-style, evaluated against a simple fixed-window comparator) over forecast residuals. A signal means *possible distribution change* only.
3. **Challenge state:** record the detector signal and open/maintain a challenge for the relevant belief/context. This signal must never write a new knowledge record or advance a revision head.
4. **Knowledge revision:** continue to require independent, verified, quality-qualified evidence and the existing explicit confirmation windows. Preserve the three-window subsequent-reversal guard until evidence justifies a change.
5. **Recovery and audit:** persist detector inputs, state transitions, reset reasons and challenge events in the existing append-only learning journal; restore detector state by replaying the scoped journal after restart. No second database or graph.

### Required safety semantics

- A drift alert is not proof that the underlying belief is false.
- The detector must not receive scenario labels, future observations, hidden truth, or evaluator metadata.
- Context mismatch, stale predictions, rejected evidence and dependent source lineages must not contribute to the detector.
- A rejected/interrupted evidence interval resets the detector window; reset is journaled.
- The detector must support both a genuine later reversal and a return to the original distribution.
- A detector alert alone cannot create, validate, refute, supersede or mutate knowledge.
- Keep the existing immutable E004 classification records, atomic E005 revision transaction, provenance checks and shared SQLite persistence.

### Development experiment E005.3.4

Use only a fresh development range, proposed seeds **53000–53099**, after verifying they are unused in repository manifests and CI history. These seeds are permanently development-only once consumed. Do not reuse 30000–30019, 40000–40099, 50000–50099, 51000–51099 or 52000–52099.

Compare on identical episodes:
- existing E005.3.3 as control;
- sequential residual detector + challenge-only behavior;
- fixed-window residual detector + challenge-only behavior;
- no-update, naive-overwrite and majority/recency controls.

Required scenarios: stationary noise, transient noise, reliable contradiction, moderate distribution shift, strong shift, misleading/dependent evidence, context/definition mismatch, and genuine later reversal/return-to-baseline.

Report per-scenario raw counts and denominators, correction recall, false challenge rate, false revision rate, post-shift reversion count, regression count/rate, detection delay, Brier score, calibration, utility, provenance failures, audit completeness and restart/replay correctness. Do not collapse these into one score.

### Development exit gates

- Reliable contradiction and moderate distribution-shift detection recall >=90% (separately reported).
- Zero post-shift reversions in the development sample.
- No detector-only knowledge revisions (must be structurally impossible and tested).
- Stationary/transient false challenge and false revision rates reported separately; false revisions <=5%.
- Misleading/dependent evidence and context mismatch must not trigger a knowledge revision.
- Genuine sustained reversal must eventually revise; return-to-baseline must be detected without oscillatory revision.
- 100% detector journal replay equivalence and complete audit records.
- Shared-core tests, restart/recovery tests and BRAIN-OS CI pass.

These are development gates, not acceptance thresholds. No held-out range is selected or executed here. A future acceptance protocol must be authored and frozen independently, with a new untouched range and separate explicit approval.

### Updated agile sequence

| Increment | Scope | Exit evidence |
|---|---|---|
| E005.3.4a | Add sequential residual detector as a pure component; define fixed-window comparator and hand-calculated fixtures | Deterministic unit tests; no database or revision side effects |
| E005.3.4b | Integrate challenge-only detector signals into shared learning cycle and append-only journal; implement restart replay | Integration, rejection/reset, replay and no-revision-on-alert tests |
| E005.3.4c | Add expanded scenario generator and paired development comparisons | Fresh development report with all denominators and scenario-level metrics |
| E005.3.4d | Review result, tune only on development data, freeze candidate and document limitations | Stable candidate and reproducible CI evidence; still no acceptance run |

**Next action:** implement E005.3.4a and b on this branch, then run focused unit/integration tests before the fresh development benchmark.


### E005.3.4a implementation status — 2026-12-09

- **PR #59:** draft/open/unmerged; branch `e005-3-sequential-drift-challenge`.
- **Pure detectors added:** Page-Hinkley-style sequential residual detector plus fixed-window comparator. Neither has a persistence or revision API.
- **Tests:** stable low-residual stream, sustained residual increase, reset, complete-window warm-up and invalid configuration/input.
- **BRAIN-OS CI #704:** passed on commit `6f23be1d992493666225d282d1030589133add37`. Shared-core regression and E005.3.4a detector tests passed. Historical benchmark steps were skipped on this PR so no consumed development seed range was reused.
- **Not yet complete:** detector integration into `SharedKnowledgeLearningCycle`, journal persistence/replay and structural proof that detector alerts cannot revise knowledge.
- **Next:** E005.3.4b integration and recovery tests. Only after that, check whether proposed development seeds 53000–53099 are unused before running any expanded benchmark.


### E005.3.4b implementation status — 2026-12-09

- **Implementation committed on PR #59 branch:** sequential residual detection is now connected to `SharedKnowledgeLearningCycle`.
- **Evidence boundary:** detector updates are produced only after the observation passes context, quality, integrity, lineage and current-head checks. Residual is the absolute error between the outcome and the probability recorded before the observation was revealed. Rejected, dependent, mismatched and stale observations journal a detector reset instead.
- **Challenge isolation:** detector alerts are held in a separate drift-challenge projection. The detector has no call path to `recordDecision`, `recordDecisionWithLearningEvent`, `reviseBelief` or the revision-head API. Existing evidence-gated confirmation windows remain unchanged.
- **Persistence:** a new `drift-detector` event type is added to the existing append-only SQLite learning journal. The schema migration rebuilds the constrained journal table transactionally, preserving event IDs, sequence numbers, payloads, indexes and append-only triggers. No second database or graph is introduced.
- **Recovery:** the learning-cycle constructor replays detector update/reset events in journal order and checks that recomputed detector output and snapshots exactly match the persisted values.
- **Tests added:** legacy journal migration and preservation; append-only/idempotency behavior; accepted-only residual input; rejected-evidence reset; drift-only alert replay without any change to knowledge record, version, status or revision events.
- **Current validation:** BRAIN-OS CI run [#718](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48328169528) passed on exact head `5d7f7ec645860479cb5e0bffae2d7f913d02db48`. The full active shared-core suite passed, including 41 learning-cycle tests and the migration/reset/replay/no-revision regressions; the standalone detector suite also passed. Historical benchmarks were skipped by the PR-base guard, so this is code/integration validation only, not scientific efficacy evidence. E005.3.4b is complete at the implementation/CI gate.
- **Known boundary:** this increment integrates the Page-Hinkley-style detector. The fixed-window comparator remains a separate pure component and is not yet integrated into the shared learning cycle or compared experimentally.
- **Next:** verify that proposed development seeds 53000–53099 are unused in repository manifests and CI history, then prepare E005.3.4c paired development scenarios. No held-out acceptance run is authorized.


### E005.3.4c development harness — 2026-12-09

- **Seed verification:** proposed range 53000–53099 is absent from the current branch's benchmark manifests and seed configuration/code search. The E005 development runner remains pinned to the consumed 52000–52099 range; no recent E005 CI benchmark run used 53000–53099. The new range remains unused and reserved for one development run.
- **Scenario extension:** added a return-to-baseline scenario with two hidden change points. Learner-facing observations still exclude scenario labels, evaluator truth and future change points.
- **Detector behavior:** the integrated detector is now bidirectional (residual increase and decrease) and re-arms after each signal, allowing later regime changes to be detected. The fixed-window comparator now reports both directions and is re-baselined after a signal in the evaluator.
- **Control isolation:** the benchmark adapter now supports a detector-disabled E005.3.3 control mode. The development runner requires the control and detector candidate to produce exactly identical knowledge revision decisions; drift detection is measured separately.
- **Development harness:** added a separate development-only manifest/config and runner for seven scenarios × 100 seeds × five policies = 3,500 policy-episodes, including 84,000 candidate observations across control and detector modes. It reports Page-Hinkley and fixed-window detection recall, false challenges, detection delay, revision detection, false revisions, regressions, calibration/utility and journal/provenance completeness.
- **Safety:** the runner is not an acceptance evaluator and cannot read or execute the frozen held-out set. It rejects any seed range other than 53000–53099 and checks all permanently closed ranges.
- **Current validation:** detector unit tests, shared-cycle tests and runner syntax validation are pending CI after this harness commit. No development benchmark has yet been run; the 53000–53099 range remains unused.
- **Next:** review CI and test results. If green, execute the single pre-registered development run on 53000–53099, retain the raw report and review per-scenario failures before any tuning. Any later tuning must use a different fresh development range.

- **Preflight:** BRAIN-OS CI now syntax-checks the development runner and executes its non-consuming dry-run, which verifies the exact seed range, scenario/policy counts and manifest/config hashes without opening a database or consuming any episode.

### E005.3.4c preflight validation — 2026-12-09

- BRAIN-OS CI run [#754](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48331597921) passed on exact head 41097f8100fa2f54a4596a45386f884b6b688d62.
- The active shared-core suite passed, including the 53-test learning/benchmark adapter suite; the detector suite passed (7/7); the development runner syntax check, non-consuming manifest preflight and 35-policy-episode smoke run on fixture seed 9000 all passed.
- The smoke run used only fixture seed 9000. It did not consume the reserved development range 53000–53099.
- The full 3,500-episode development benchmark has not yet run. The PR workflow now supports a one-time enhancement-label trigger for PR #59 as well as manual workflow dispatch; the old benchmark steps remain skipped on this PR base.

### E005.3.4c manual-dispatch readiness — 2026-12-09

- BRAIN-OS CI run [#760](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48332254009) passed on exact head e21b2a005a574e5e730d60f29ad4e5f7e9abd4b3. Shared-core regression, detector tests, runner syntax, non-consuming preflight and the separate-seed smoke run all passed.
- The full development benchmark step was correctly skipped on ordinary PR CI. No seed in 53000–53099 has been consumed.
- **Next action:** manually dispatch BRAIN-OS CI on branch e005-3-sequential-drift-challenge with input e00534_development=true. This will run only the new E005.3.4 development benchmark (the older benchmark steps are explicitly skipped for workflow_dispatch) and retain the report artifact. Review that report before E005.3.4d tuning.

### E005.3.4c one-time development execution trigger

- Reserved development seeds 53000–53099 are authorized for this single development run only. The trigger commit is marked with the unique token [E00534-DEV-ONCE-53000-53099].
- The CI workflow runs the paired E005.3.4 benchmark only for this exact push-token condition. All historical E005 benchmark steps remain disabled, and the runner rejects workflow reruns (attempt number greater than one).
- This is development evidence only. The held-out acceptance set remains untouched and requires separate approval.

### E005.3.4c execution outcome — 2026-12-09

- One-time development workflow run [#770](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48333319399) completed successfully on source commit `62b56b8e67a89aaec3f09065c44852e2fd63f17c`. The E005.3.4 paired development benchmark step returned success after executing the configured 7 scenarios × 100 seeds × 5 policies.
- **Evidence-retention failure:** the report-upload step was skipped because its condition still matched the old trigger token rather than the actual one-time push message. No workflow artifact was retained, and the runner's temporary report is no longer available. Per-scenario metrics and the development gate outcomes therefore cannot be reviewed or claimed.
- **Seed safety:** 53000–53099 are permanently marked consumed and closed. The runner manifest is now disabled; do not rerun or replace this range. The workflow report-retention condition has been corrected for future runs.
- **Acceptance status:** E005 remains unaccepted. A successful benchmark process without its immutable report is not scientific acceptance. The held-out acceptance set remains untouched.
- **Next:** obtain approval for a different fresh development-only range, verify it unused, then run a new one-time paired benchmark with artifact retention verified before execution. Do not start E005.3.4d tuning until a reviewable report exists.

### Post-run recovery and next authorization — 2026-12-09

- The report-retention condition is corrected and the consumed 53000–53099 range is blocked in the manifest. BRAIN-OS CI run [#780](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48334477262) passed on exact head `1d0031b6c796719f45283c295cb2ee6fcf2629dd`.
- A candidate replacement development range 54000–54099 is absent from repository seed manifests/code and the latest 100 workflow runs. This is only a non-consumption check; the range is **not yet approved or reserved**.
- Before any new benchmark, require explicit approval for 54000–54099. The new run must use a new manifest/source commit and verify the artifact upload condition before execution. No E005.3.4d tuning or E005 acceptance is permitted without a reviewable report.


### E005.3.4d — stale evidence-window correction and development review (2026-12-09)

- **Development benchmark reviewed:** run [48335873541](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48335873541), fresh development range 54000–54099. The workflow and artifact validation succeeded, but benchmark `overallPass=false`. Detection recall was 100% for reliable contradiction, 97% for moderate shift and 92% for return-to-baseline. Regression gate failed with nine post-return first-revision regressions. Stationary/transient scenarios also showed excessive detector false challenges. The range is consumed and permanently closed.
- **Root cause:** the first-revision confirmation window could pass on accumulated contradictions from the previous regime even after the latest observations had returned to baseline. Evidence was valid individually but stale as a description of the current regime. This is a confirmation-window freshness defect, not evidence that detector alerts should control revision.
- **Learning fix:** the shared revision gate now requires both latest independent observations to support a first revision. Later reversals retain the existing three complete confirmation windows and require at least one of the latest two observations to support the reversal. Reaffirmation uses the corresponding latest-two consistency check. Existing quality, integrity, lineage, context, current-head and audit gates remain in force; detector alerts remain challenge-only.
- **Regression coverage:** added a deterministic seed-independent test reproducing a mixed stale window (six old-regime contradictions followed by baseline evidence), verifying no revision, then verifying a later sustained shift can revise after the inconclusive window is discarded. Existing retry, moderate-shift sensitivity, later-reversal, recovery and detector/control parity tests remain in the suite.
- **Parity and smoke validation:** control/detector parity now compares revision decisions and gate metrics rather than episode-specific evidence IDs/source references. Those provenance records remain distinct and auditable. The dry-run preflight can validate a consumed/closed range without reserving or executing it; the separate smoke fixture still uses seed 9000 only.
- **Current validation:** BRAIN-OS CI run [48340741159](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48340741159) passed on exact head `efeb2eb0bf04632dcb3fe3c584e64ca8678c7077`: active shared-core suite 54/54, detector suite 7/7, runner syntax, non-consuming preflight, smoke execution and smoke-report validation all passed. The full development benchmark was skipped. This is code and smoke validation, not a new efficacy benchmark.
- **Seed and acceptance safety:** 53000–53099 and 54000–54099 are consumed/closed and must never be reused. No replacement development range is currently reserved or approved. No held-out acceptance run is authorized; PR #59 remains draft/open/unmerged.
- **Next:** review this correction, then identify a genuinely fresh development-only range, verify it against manifests and CI history, and obtain explicit approval before a new one-time benchmark. Do not merge or start held-out acceptance from this CI result.


### E005.3.4e — focused residual drift detector redesign (2026-12-09)

- **Evidence prompting redesign:** E005.3.4 development run [#48349475532](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48349475532) showed the Page-Hinkley telemetry was excessively noisy: it produced false challenges across stationary, transient-noise and misleading-evidence episodes. The detector remained isolated from revision decisions, so this was an alert-quality defect, not a knowledge-revision regression.
- **Root cause:** the running reference and automatic re-arming after each signal allowed repeated noise excursions to become challenge events. A signal was being treated as an event too readily rather than as a statistically supported change against a stable context baseline.
- **Redesign:** add ConfirmedResidualShiftDetector. It collects an initial 12-observation context baseline, then compares non-overlapping blocks of 8 accepted residuals. A signal requires a material mean change (>=0.2) and a variance-aware threshold (2.35 × standard error). One complete comparison block is the minimum evidence unit; the observations must already have passed the learning cycle's context, quality, integrity, current-head and lineage checks. After a confirmed signal, that block becomes the new baseline so a later return-to-baseline can be detected. Rejected evidence still resets the detector.
- **Safety boundary:** alerts remain challenge-only. The detector has no revision API and does not alter the evidence-gated knowledge lifecycle. The journal stores detector identity, options, inputs, outputs and snapshots; replay supports both legacy Page-Hinkley events and the new detector.
- **Focused tests:** deterministic tests cover stable stationary residuals, interrupted/transient evidence, sustained increase, later return-to-baseline, reset/configuration and journal replay without knowledge-head mutation. A fixed-seed 200-episode calibration fixture requires stationary false-alert rate <=5% and moderate-shift detection recall >=90%. This is a unit-level calibration fixture, not a substitute for the paired development benchmark.
- **Implementation:** draft PR [#60](https://github.com/kjagan75/brain-os-cell-os1/pull/60), branch e005-3.4-confirmed-drift-redesign. No merge requested or performed.
- **Validation:** BRAIN-OS CI run [#844](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48353576330) passed the shared-core suite, detector unit tests, benchmark syntax/preflight and separate fixture smoke run. The development benchmark was skipped; no seed range was consumed.
- **Next:** review the focused CI evidence, then prepare a small detector-only paired development comparison (stationary, moderate shift, transient interruption, context mismatch and return-to-baseline). Verify a fresh development range against manifests and Actions history and obtain explicit approval before running it. Do not touch the held-out acceptance set.


### E005.3.4f — focused detector-only paired comparison (2026-12-09)

- **Execution:** one-shot GitHub Actions run [#48355336513](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48355336513) completed successfully on fresh development seeds **56000–56019**. The immutable report is retained as artifact [#16309983235](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48355336513/artifacts/16309983235); the summarized result is committed at `e005/bench/e005.3.4-detector-only-result.json`.
- **Scope:** 20 seeds × 5 scenarios = 100 paired episodes / 200 detector episode runs. Both detectors received identical residual streams. No learning policies, knowledge revisions, held-out acceptance data, tuning, retries or reruns were involved. Seeds 56000–56019 are now permanently closed.
- **Stationary noise:** legacy Page-Hinkley 0/20 false-challenge episodes; confirmed detector 0/20.
- **Moderate shift:** both detected 20/20 episodes. Mean delay was 3.35 steps for legacy versus 12.6 for confirmed.
- **Transient interruption:** legacy emitted false challenges in 20/20 episodes; confirmed detector emitted 0/20, after five anomalous observations and the specified rejected-evidence reset.
- **Context mismatch:** with context-keyed detector instances, both produced 0/20 false challenges. A deliberately shared-state diagnostic using the confirmed detector generated alerts in 20/20 episodes (56 signals total). Therefore context isolation is a required responsibility of the caller/router; the detector itself does not know context.
- **Return-to-baseline:** both detectors detected the upward and downward transitions in 20/20 episodes. Confirmed detector mean delays were 7 and 11 steps, versus 3.4 and 3.75 for legacy.
- **Decision:** all six focused diagnostic gates passed. Keep the confirmed detector as the safer candidate for transient-noise handling, but do **not** call it a replacement-ready winner: the reduced false-challenge rate comes with materially slower detection. Context-keyed routing must be an explicit invariant in the shared learning cycle.
- **Next focused engineering task:** improve detection latency without reintroducing single-block transient sensitivity. Prefer a small sequential evidence accumulator over lowering the fixed effect threshold. Add context-keyed routing assertions to the learning-cycle integration tests. Any efficacy comparison of a changed detector must use a separately verified fresh development range and explicit approval. Do not revisit seeds 56000–56019 or touch held-out acceptance data.


### E005.3.4g — sequential evidence and context isolation (2026-12-09)

- **Sequential evidence accumulator:** added non-overlapping four-observation micro-windows and a two-of-three same-direction evidence rule. The confirmed detector can now signal a sustained shift after two qualifying four-observation micro-windows (eight anomalous observations), rather than waiting for a full eight-observation block to be evaluated as a single unit.
- **Transient guard:** a five-observation interruption can produce only one complete anomalous micro-window, so it cannot satisfy the two-of-three confirmation rule. The initial baseline is 16 observations. The variance-aware threshold and material-effect floor remain in force, with the development candidate multiplier set to 1.8 after the calibration fixture exposed a sensitivity/false-alert tradeoff at 2.35.
- **Context identity:** shared-cycle detector keys now use an unambiguous serialized beliefKey/context tuple instead of delimiter concatenation. This prevents accidental key collisions and keeps interleaved contexts isolated.
- **Tests:** added accumulator unit coverage, five-point transient rejection and eight-point sustained-shift timing, plus shared-cycle interleaved-context and journal-replay assertions. Existing challenge-only replay tests continue to assert no knowledge-head/version/status or revision-event changes from detector alerts.
- **Validation boundary:** run detector unit tests and shared-cycle integration/replay tests, then full BRAIN-OS CI. This is code validation only; no benchmark seeds, development efficacy data or held-out acceptance data are accessed.

- CI trigger: PR #63 retargeted to the active E005 integration base so the canonical BRAIN-OS CI workflow can validate this increment; no benchmark job is enabled for this branch.


- **Validation completed:** BRAIN-OS CI run [#48360683710](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48360683710) passed on code commit `42d97bc231836f1f4894c69bc4b2f964b8e48b2a`. The active shared-core regression suite passed, including all 63 brain-os ingestion/learning tests; the detector unit suite passed 14/14. Development benchmark syntax, non-consuming preflight, fixture smoke run and smoke-report validation also passed. All efficacy benchmark steps were skipped; no development or held-out seed ranges were consumed.
- **PR:** [#63](https://github.com/kjagan75/brain-os-cell-os1/pull/63), open and unmerged. This increment is code/CI validated only; efficacy improvement still requires a separately approved fresh development comparison.


### E005.3.5 — one-shot three-arm sequential detector comparison (2026-12-09)

- **Implementation / review:** PR [#64](https://github.com/kjagan75/brain-os-cell-os1/pull/64), branch `e005-3.5-three-arm-57000`, open and unmerged. Adds the three-arm runner, the historical prior-confirmed detector pinned to `0878c56`, a frozen manifest, strict report validator and a one-shot trigger in the existing BRAIN-OS CI workflow.
- **Frozen scope:** one run using development seeds **57000–57019**, 20 seeds × 5 scenarios = 100 paired episodes / 300 detector episode runs. All three arms received the same deterministic residual stream. Detector inputs were residual values only. Context-keyed routing was used; shared-state diagnostics were reported separately. No learning policies, knowledge revisions, held-out acceptance data, tuning, retries, reruns or seed replacement.
- **One-shot execution:** BRAIN-OS CI run [#48373773445](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48373773445), attempt 1, completed successfully and retained artifact `e005.3.5-three-arm-57000-57019`. The report was generated and validated; the seed range is now consumed and permanently closed.
- **Stationary noise:** all three arms produced 0/20 false-challenge episodes.
- **Moderate shift:** all three detected 20/20. Mean delays: legacy Page-Hinkley 3.3 steps; prior confirmed 12.2; current sequential 9.2. Current versus prior paired mean delay difference was -3.0 steps (candidate minus prior), median -4, approximate 95% CI [-4.12, -1.88].
- **Transient interruption:** legacy Page-Hinkley produced false challenges in 20/20; both confirmed detectors produced 0/20.
- **Context mismatch:** correctly context-routed false challenges were 0/20 for all arms. Deliberately shared-state diagnostics generated alerts in 20/20 episodes for all arms; current sequential detector generated 62 shared-state signals. This reinforces that context isolation must remain an invariant of the shared learning-cycle router.
- **Return-to-baseline:** prior confirmed detected both directions in 20/20 episodes (mean increase/decrease delays 7.0/11.4). Current sequential detected increases in 19/20 (mean 7.42) but decreases in 0/20. The overall detector efficacy gates therefore **failed**; this result is not acceptance evidence.
- **Root cause:** after a shift that began partway through the comparison stream, the current detector included pre-shift quiet observations in the next baseline. This diluted the confirmed regime baseline and suppressed the later downward-shift signal.
- **Correction:** current detector now rebuilds its baseline only from the two same-direction four-observation micro-windows that supported the confirmed challenge. Added a regression test with an intervening quiet window, a sustained increase and a subsequent return-to-baseline decrease.
- **Post-fix validation:** BRAIN-OS CI run [#48374269223](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48374269223) passed the shared-core suite, detector unit tests, new delayed-shift regression, three-arm runner syntax/protocol tests and non-consuming preflight. The efficacy benchmark was skipped; no seeds were consumed by this validation.
- **Decision / next gate:** keep PR #64 open and unmerged. The baseline correction is code/CI validated, not efficacy validated. Before another comparison, identify and verify a genuinely fresh development-only seed range and obtain explicit user approval. Do not rerun 57000–57019 or access held-out acceptance data.


### E005.3.7 — independent corrected-detector review (2026-12-09)

- **Review:** independent static review of PRs #64/#65 plus raw episode evidence from the retained E005.3.6 report. No benchmark was run and no seeds were consumed.
- **Seed 58018:** the initial baseline mean is 0.137555. Under the 0.20 material-effect floor, only two of five high-regime micro-windows qualify, separated by non-qualifying windows. The two-of-three rule therefore does not confirm the upward transition. Without a high-regime re-baseline, the later return to low residuals cannot produce a downward challenge. The paired misses are one linked boundary-sensitivity case.
- **Implementation review:** the baseline correction uses only past, same-direction supporting windows; no future-observation leakage was found. However, `comparisonWindowSize=8` is stored but the active micro-window size is fixed at four; `confirmationsRequired=1` is stored but the accumulator remains fixed at two-of-three. These constructor/manifest settings are misleading and need correction or removal.
- **Decision:** **NOT READY FOR INTEGRATION.** Keep PRs #63/#64/#65 open and unmerged. Resolve configuration semantics, add boundary/state-transition regression tests, preserve challenge-only/evidence-gated revision semantics, and pass shared-core CI before proposing integration. Any new efficacy run requires a fresh unused development range and explicit approval. Held-out acceptance remains separate.
- **Review record:** `e005/reviews/E005.3.7-independent-detector-review.md`.


### E005.3.8 — detector configuration and robustness correction (2026-12-09)

- **Branch:** `e005-3.8-detector-config-robustness`, based on the E005.3.7 review branch. PRs #63–#66 remain open/unmerged; no merge is authorised by this increment.
- **Configuration contract:** `comparisonWindowSize` is the total observation count in a comparison horizon and must be an even integer >=4. The detector derives each non-overlapping micro-window as `comparisonWindowSize / 2`; with the active value 8, each micro-window is 4 observations, preserving the reviewed 2-window/8-observation behaviour. `confirmationsRequired` now directly controls the sequential accumulator and is constrained to 2 or 3 confirmations among the latest three comparisons. The misleading value 1 is rejected; the active development candidate configuration is updated to 2.
- **Historical evidence:** consumed E005.3.5/E005.3.6 manifests and reports remain immutable historical records; their recorded configuration values are not rewritten. Their runs are not repeated. The candidate development configuration for future development work is corrected separately.
- **Regression coverage added:** comparison-window derivation and three-of-three confirmation; sustained borderline shift below the 0.20 material-effect floor; two qualifying same-direction windows separated by one quiet window; seed-58018 boundary pattern followed by return to baseline; snapshot/reset visibility of effective settings and state.
- **Safety:** detector remains telemetry/challenge-only. No knowledge revision, persistence, evidence/provenance gate or shared learning policy was changed. No benchmark was run, no seeds were allocated or consumed, and no held-out data was accessed.
- **Validation:** canonical BRAIN-OS CI run [#48384435714](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48384435714) passed on code tree `bd02ee415f7741f09cf0628e68c76a8658a665b3`: active shared-core regression (69/69), detector unit tests (20/20), benchmark protocol syntax/preflight and smoke fixture all passed. Efficacy benchmark steps were skipped; no development or held-out seed ranges were consumed. The earlier CI runs exposed a stale journal-replay fixture still specifying the legacy value `confirmationsRequired=1`. The detector now rejects that value for new configuration while normalizing historical journal entries to the old effective two-of-three behaviour; a dedicated legacy replay regression was added and the final CI run passed. E005.3 remains unaccepted; E005.4 held-out evaluation and E005.5 integration/release remain blocked.


### E005.3.9 — independent implementation review (2026-12-09)

- **Review record:** `e005/reviews/E005.3.9-independent-implementation-review.md`.
- **Decision:** implementation review passes for a separately approved fresh development-only efficacy evaluation. This is not integration, merge, or held-out acceptance approval.
- **Configuration:** `comparisonWindowSize` now determines the micro-window size; `confirmationsRequired` now controls the latest-three evidence accumulator (2 or 3). New configurations reject 1; legacy journal replay normalizes historical value 1 to its former effective two-of-three behaviour.
- **Regression and safety:** boundary, quiet-gap, seed-58018 unresolved-state, non-default configuration, snapshot/reset and historical replay tests were reviewed. Detector alerts remain challenge-only and cannot bypass the evidence/provenance-gated knowledge revision lifecycle.
- **CI:** BRAIN-OS CI #48384435714 passed shared-core and detector validation. Efficacy benchmark jobs were skipped; no seeds were consumed.
- **Open clarification before integration:** a three-of-three detector signal still re-baselines from the latest two same-direction supporting micro-windows. Document this as an intentional independent baseline policy and add a direct regression assertion.
- **Next:** propose a frozen development-only paired efficacy protocol, verify a genuinely fresh range against all manifests and CI history, and obtain explicit user approval before any run. Do not reuse 58000–58019 or access held-out ranges.
- **PRs:** #63–#67 remain open/unmerged; no merge is authorised by this review.


### E005.3.10 — development protocol and seed freshness proposal (2026-12-09)

- **Review record:** `e005/reviews/E005.3.10-development-protocol-review.md`.
- **Protocol proposal:** `e005/bench/e005.3.10-development-protocol-proposal.json`.
- Re-baseline policy is now explicit: after either two-of-three or three-of-three challenge confirmation, exactly the latest two same-direction qualifying micro-windows form the new baseline. A three-of-three regression test asserts this policy; the two-of-three quiet-gap test remains.
- Proposed fresh development range: **59000–59019**. Audit found no use in the reviewed E005 manifests/triggers, branch names, commit/issue searches, or Actions history (618 E005-related runs in the first ten Actions pages; no E005 runs in pages 11–30). Range is **not reserved** pending approval.
- Proposed paired protocol: seven scenarios, 20 seeds, 140 paired episodes, three detector arms / 420 detector episode runs. Retains the six prior detector gates and adds a near-boundary sustained-shift gate and an intermittent-boundary false-challenge gate.
- No benchmark was run; no seed was reserved, allocated or consumed; no held-out data was accessed. A dedicated one-shot runner and validator must be implemented and pinned before execution.
- Separate E005.4 full-cycle held-out run #48312495492 on 40000–40099 failed the distribution-shift safety gate (three post-shift reversions); that held-out range is permanently closed and is unrelated to this detector-only development protocol.
- **Next gate:** obtain explicit approval of the 59000–59019 range and protocol before preparing the one-shot execution trigger or running any efficacy benchmark.


**E005.3.10 CI update:** BRAIN-OS CI #48389191470 passed on `d9998fe67ece409fd8aba929ad40cfb21af3b87a`. Detector tests passed 21/21, shared learning tests 70/70, E005.3.5 protocol tests 4/4, and non-consuming preflights/smoke passed. Efficacy execution was skipped; no proposed seed was consumed.
