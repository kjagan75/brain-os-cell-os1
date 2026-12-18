# E7 — Progressive Learning Under Partial Observability

**Status:** E7.0–E7.15 implementation candidate committed. Exact-head BRAIN-OS CI and Release Validation passed on `fa70e74b2a5d247384078c459a1d3669ceb2a22d`; CI/Release E7 report JSON were inspected and matched. Formal E7 closure remains gated on external independent review.
**Parent:** E6 bounded unfamiliar-environment generalisation and adaptation.
**Base:** `e6-unfamiliar-environments` at E6 final head `3dc55d29961761ac0f1a4b433dbbb4bbd4f56ac0`.
**Governance:** Stacked feature branch and draft PR only. No merge, no protected-branch mutation, no change to `main`.

## Objective

Test whether BRAIN-OS can progressively construct and revise useful beliefs about entities, properties and relations when each observation exposes only a subset of the environment. The learner must distinguish **unknown/not observed**, **observed absent**, and **observed present**; accumulate evidence over time; expose uncertainty; and choose safe observations that reduce uncertainty.

This is a bounded synthetic research milestone, not an AGI claim.

## Threat model and non-negotiable rules

1. The evaluator alone owns the complete latent world and ground-truth labels. Learner inputs contain only partial observations and explicitly supplied provenance.
2. Missing fields are unknown, never silently treated as false, absent, or negative evidence.
3. An explicit observed-absence marker is distinct from a missing field. Null is not overloaded to mean both.
4. No stable hidden entity IDs, future observations, evaluator labels, generator seeds, or observation masks may leak to the learner.
5. Evidence must retain source observation IDs; repeated copies of one observation cannot count as independent support.
6. Beliefs must include confidence/support and remain revisable. Contradictory evidence must lower confidence or preserve multiple hypotheses, not be overwritten silently.
7. The learner must abstain when evidence is insufficient or competing hypotheses are indistinguishable. False merges and false discoveries are reported separately from abstention.
8. Exploration recommendations may request only observations/actions declared available by the environment. The learner cannot inspect the hidden state or invoke external side effects.
9. Freeze seeds, splits, observation mechanisms, metrics and acceptance thresholds before aggregate results are examined.
10. Keep E5/E6 code and results unchanged except for explicit, regression-tested integration required by E7. No LLM oracle, web dependency, or extra workflow.

## Frozen observation mechanisms

- **PO-01 Random masking (MCAR):** feature observations are independently hidden at controlled rates.
- **PO-02 Context-dependent masking (MAR):** visibility depends on other *observed* context, not the hidden value being predicted.
- **PO-03 Value-dependent masking (MNAR):** visibility depends on the hidden value. This is a deliberately difficult case; report identifiability limits and do not claim unbiased recovery.
- **PO-04 Delayed evidence:** facts become observable only in later frames.
- **PO-05 Intermittent visibility:** entities and relations disappear and reappear; disappearance is not evidence of destruction.
- **PO-06 Contradictory/noisy evidence:** observations can conflict; preserve provenance and uncertainty.
- **PO-07 Progressive novelty:** new entities, properties and relation tokens appear after initial learning.
- **PO-08 Observation-budget constraints:** each additional observation has a declared cost; evaluate information gain per cost and coverage.

## Frozen train/test discipline

- Use disjoint world seeds and entity identities between training, validation and held-out evaluation.
- Use at least eight deterministic seeds for the initial report; publish every seed-level result and raw denominator.
- Evaluator latent state and masks are stored separately from learner-visible observations.
- Compare against: no-memory single-frame baseline, last-observation baseline, frequency/majority baseline, E5 open-world learner where input contracts permit, random exploration, and oracle-information upper bound (clearly labelled evaluator-only).
- Include shuffled-observation and duplicated-evidence negative controls.
- Report each observation mechanism separately; do not average away MNAR or sparse-evidence failures.

## Milestone sequence and gates

- **E7.0 — Protocol freeze:** this threat model, observation taxonomy, train/test split, baselines, metrics and acceptance gates are committed before implementation.
- **E7.1 — Partial-observation generator:** deterministic world and observation generation; latent truth isolated; property tests prove masking does not mutate latent worlds and learner inputs contain no hidden labels/masks.
- **E7.2 — Evidence and belief ledger:** tri-state fact semantics (unknown / observed absent / observed present), provenance, duplicate suppression, confidence and contradiction handling.
- **E7.3 — Progressive abstraction:** update entity/family/relation hypotheses from incomplete observations; calibrate confidence and abstain under ambiguity; do not merge on a single shared cue.
- **E7.4 — Active information gathering:** rank available observations by expected uncertainty reduction per cost; compare with random and fixed-order exploration; validate no hidden-state access.
- **E7.5 — Temporal and changing visibility:** delayed/intermittent observations, contradictions, return observations and retention; distinguish unseen from changed.
- **E7.6 — Adversarial held-out evaluation:** eight-seed frozen suite, baselines, negative controls, raw metrics, calibration and failure analysis.
- **E7.7 — Independent review and exact-head validation:** independent code/protocol/evidence review, fixes, BRAIN-OS CI and Release Validation on the exact final commit.
- **E7.8 — Safe BRAIN-OS integration seam:** publish an optional adapter and stable module API; allow ingestion, belief queries and bounded observation recommendations only. No direct action execution, evaluator access, or invasive changes to the shared cognitive core.

## E7.5 temporal semantics implemented

- Missing entities during a frame are treated as unobserved, not destroyed. Retained beliefs expose `fresh`, `stale` or `unseen` metadata without deleting evidence.
- Delayed facts receive their own observation clock; return observations refresh freshness while preserving provenance.
- Contradictory return evidence remains contested. Episode ticks are monotonic, and tracking tokens plus observation IDs are namespaced by episode to prevent cross-episode evidence joins.
- Replayed frames are idempotent; altered replay content is rejected.

## E7.6 evaluation scope

- Eight deterministic held-out seeds, 12 frames per seed, eight entities per world, and five scalar facts per entity.
- Evaluates MCAR feature masking, deterministic intermittent entity visibility and one delayed fact. Reports temporal memory, last-observed, final-single-frame and frequency/majority baselines with per-seed raw denominators.
- Evaluator computes metrics from latent truth only after learner observations are generated. The report explicitly lists limitations.
- This initial evaluator does not yet establish MNAR/MAR recovery, semantic identity inference, true concept drift, calibrated probabilities, causal learning or broad exploration superiority.

## E7.8 integration boundary

- `e7/index.mjs` exports the E7 public API. `PartialObservabilityAdapter` is opt-in and side-effect-free: it ingests observations, queries beliefs and recommends declared observation request IDs. It does not execute actions or connect to hidden evaluator state.
- Shared-core production wiring is intentionally deferred until independent review and exact-head validation pass.

## Metrics

- Fact-level precision/recall and coverage, separately for present and explicitly absent facts.
- Unknown-state calibration (Brier score or a justified alternative), confidence calibration and selective risk/abstention.
- Family pairwise precision/recall/F1, false merges and false splits with raw pair denominators.
- Evidence provenance integrity, duplicate-evidence resistance and contradiction response.
- Time-to-discovery / observations-to-threshold and retention after gaps or return.
- Exploration information gain, gain per observation cost, and regret versus random/fixed-order baselines.
- Per-mechanism results (MCAR/MAR/MNAR etc.); MNAR identifiability and unobservable facts must be reported as limitations, not scored as learner defects or successes without an identifiable target.

## Acceptance gates

- No hidden-state, label, mask, seed, or future-observation leakage in learner-visible objects.
- Missing is never treated as negative evidence; explicit absence remains distinguishable from unknown.
- Duplicate observations do not inflate independent evidence.
- Contradictions are represented and cause confidence revision; no silent last-write-wins.
- Held-out performance exceeds simple baselines on predeclared learnable tasks without exceeding false-merge/false-discovery safety limits; results are reported with raw denominators and limitations.
- Active exploration beats random exploration on information gain per cost on the frozen learnable suite, with honest uncertainty and no oracle access.
- All failures, low-coverage cases and MNAR limits remain visible in the report.
- Exact final-head BRAIN-OS CI and Release Validation pass; independent review has no unresolved critical/high findings.

## Explicit non-claims

Synthetic partial-observation success does not establish real-world perception, semantic grounding, causal understanding, arbitrary open-world generalisation, autonomous agency, consciousness or AGI. MNAR cases may be fundamentally unidentifiable without additional assumptions or interventions.


## E7.9-E7.12 benchmark v3 extension (implemented; exact-head validation pending)

- Adds conservative complete-link abstraction induction across two incomplete views in each of eight held-out synthetic worlds (12 entities per world); it excludes contested attributes and scopes opaque tracking tokens by episode.
- Evaluates discovered families with pairwise precision/recall/F1, false-merge/false-split denominators, and transfer to unseen entities; evaluator-only family labels never enter the learner API.
- Integrates planner-selected observations into the progressive belief learner and compares actual posterior-entropy reduction against deterministic random and fixed-order policies under the same three-unit observation-cost budget across 64 episodes.
- Exercises MCAR, MAR, MNAR, delayed evidence, explicit absence, contradictory evidence, shuffled evidence order, duplicate replay, altered replay and out-of-order temporal frames.
- Adds an eight-seed temporal evidence comparison across intermittent stable facts, duplicate-amplified noise and state drift; reports selective accuracy, coverage, false-conclusion rate, raw versus deduplicated majority, and replay-safe abstention.
- The extension report is emitted as valid machine-readable JSON alongside E7.6 results. Results remain synthetic and bounded; independent review and exact-head CI/Release Validation remain mandatory.

### E7.13-E7.14 closure status

- E7.14 exact-head validation passed on `fa70e74b2a5d247384078c459a1d3669ceb2a22d`: BRAIN-OS CI and Release Validation succeeded; the two E7 report artifacts were inspected and their JSON contents matched.
- E7.13 external independent review remains outstanding. The implementation-side review is not represented as independent sign-off. Formal E7 closure remains blocked until a reviewer independent of the implementation confirms the protocol, code and evidence and any findings are resolved.


## E7.15 generalisation and relational induction (implementation candidate)

- Added open-vocabulary attribute-pattern induction and relation-graph induction in `e7/src/e7-15-generalisation.mjs`. Feature keys and values are read from observations; relation edges are grouped by observed graph structure. Replayed edges are idempotent and present/absent conflicts remain contested.
- Eight synthetic held-out worlds contain 48 entities. E7 attribute induction obtains pairwise precision/recall/F1 of 1.0 on this deliberately separable task (552/552 within-family pairs; zero false merges/splits).
- The exact key-value signature baseline also obtains F1 1.0. Therefore this result does **not** show that E7's abstraction method is superior to a simpler exact-signature method. The existing E5 learner, on the same observations and edges, obtains F1 0.624 (424 true-positive pairs, 384 false merges, 128 false splits); the evaluator-only oracle is 1.0. This narrow synthetic comparison is not a general model ranking.
- Relation evaluation discovers two supplied relation labels across 32 observed edges and three outgoing-pattern groups. It tests graph-structure induction, not invention or semantic understanding of relation meanings.
- Dependent exploration uses eight possible branches and a two-observation budget. Active selection obtains 4.0 bits of expected information gain versus 3.125 for the deterministic random schedule and fixed-order baseline. This is a controlled synthetic dependent-query task, not broad real-world exploration.
- Temporal state-change support exposes a current-state view only for an explicitly authoritative transition that names the exact latest observation it supersedes. Across eight cases, history preservation, current-state resolution and provenance retention each pass 8/8. Ordinary contradictory observations remain contested and unresolved.
- The benchmark introduces novel feature names and values through the environment; the learner discovers recurring signatures but does not invent unobserved properties or semantic concepts.
- E7.15 exact-head CI, Release Validation and artifact inspection remain required after the final code/documentation update. E7.13 external independent review remains outstanding. Broader noisy/dependent exploration and semantic relation/property discovery remain open research limitations.


## E7.16 internal review and corrective hardening (in progress)

- Internal implementation-side review recorded in `e7/E7_16_INTERNAL_REVIEW.md`; it is not external independent sign-off.
- Corrected E7.15 benchmark language and output fields: the pooled eight-world comparison is explicitly a multi-world synthetic consistency task, not a held-out train/test result. Added a separate frozen 4-world training / 4-world held-out transfer check across 24 test entities. The test worlds repeat the same feature keys/values; E7 and exact-signature baseline both score F1 1.0, so this is signature transfer, not evidence of novel-property or semantic generalisation. Harder noisy/novel-combination split remains an acceptance blocker.
- Relation evidence now rejects malformed/unknown statuses instead of silently treating them as present. Attribute evidence validates tri-state status and scalar/value semantics; explicit unknown facts are excluded from signatures.
- Active exploration random control now averages 128 seeded independent candidate draws per branch rather than one hand-authored permutation. CI exposed and prompted correction of an initial seed-stride defect.
- Added regression tests for strict evidence contracts and the corrected benchmark scope.
- External independent review remains outstanding because no reviewer username/team slug has been supplied.
- Exact-head validation passed on `d82ac83eb5b774e6d0fc94b0b1773970716d398d`: BRAIN-OS CI run `50318952646` succeeded; Release Validation run `50318952592` succeeded; E7 suite passed 76/76 tests; CI and Release E7 report artifacts were downloaded and their JSON bytes matched (SHA-256 `e342d91008e2786b917c34e074caad0156512839655058a111badd3c2d08a593`). This validation is for the code/documentation head before this final review-status update. E7 remains not accepted pending external independent review and the harder novel-combination/noisy generalisation evidence; PR #286 remains draft and unmerged.


## Current status after E7.17 work (18 December 2026)

### E7 merge verification
- PR #286 was merged into `e6-unfamiliar-environments` at merge commit `07fae8d72a4ca6b8aa1b78bbb5a7accc8e2b2637`; the branch head resolves to that exact commit.
- On the merged commit, BRAIN-OS CI run `50324022130` succeeded and BRAIN-OS Release Validation run `50324011173` succeeded. The Release Validation artifact includes the E7 report.
- This verifies the E7 merge on E6; it does not constitute formal E7 acceptance.

### E7.17 — Disjoint-world prototype transfer
- Added `e7/src/e7-17-open-world.mjs`: aggregates stable facts across partial views, excludes contested facts, deduplicates identical observation replays, rejects altered replays, discovers complete-link attribute prototypes without evaluator labels, and classifies held-out entities with an explicit abstention threshold.
- Added `e7/test/e7-17-open-world.test.mjs` and integrated the E7.17 report into `e7/src/run-evaluation.mjs`.
- Frozen split: four training worlds, four validation worlds and four test worlds; 72 entities in each partition. World identities and entity tracking tokens are disjoint. Evaluator family labels are kept outside learner inputs. Test worlds include previously unseen feature keys.
- Preliminary exact report from head `1c365a27d3e3e191ecb672c11c097f70de087a04`: prototype transfer F1 0.945223, precision 1.0, recall 0.896135, coverage 0.944444, false merges 0; exact-signature baseline F1 0.0 and coverage 0; validation F1 1.0; four deliberately uninformative held-out entities abstained (4/4).
- The same E7.17 results were reproduced after altered-replay rejection was added, on code head `c69539d0bc4ac25d610f3e3fb7099da0a24d4b3e`; the E7 CI job passed and the report artifact was inspected.
- Important limits: family marker rules are shared across disjoint worlds; the task is synthetic scalar-attribute transfer, not novel semantic concept invention. The prototype method is a bounded similarity heuristic, not a causal or relational learner. Exact-signature baseline has zero coverage on this deliberately compositional test, so the result shows benefit over that specific baseline, not universal superiority.
- Replay contract: an identical observation replay is idempotent; reuse of an observation ID with altered content is rejected. Conflicting fact values remain contested and are excluded from stable prototypes.

### Independent review and acceptance
- An external independent reviewer has not yet reviewed E7.9–E7.17. The internal implementation-side review is not independent sign-off.
- No repository CODEOWNERS file was found; PR #286 has no submitted reviews or requested reviewers. Recent inspected commit authors are the repository owner. A genuine independent human reviewer is therefore still a blocker.
- PR #287 is the E7.17 draft follow-on against `e6-unfamiliar-environments`; it remains unmerged.
- Exact-head full BRAIN-OS CI and Release Validation are still required after the final documentation update. The E7 job has passed on the code head above; the full workflows were still running at the time of this record.
- **Formal E7 decision: NOT ACCEPTED.** Do not enter E8 until independent review, finding resolution, independent re-review and exact-head CI/Release Validation are complete.


### E7.17 exact-head validation addendum (code head before this addendum)

- Code head: `1bd64b908cbe03f3602657d35c70bbbe2dd7d5aa`.
- BRAIN-OS CI push run [50326190619](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50326190619): success.
- BRAIN-OS CI pull-request run [50326203178](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50326203178): success.
- BRAIN-OS Release Validation [50326190702](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50326190702): success.
- E7 progressive partial-observability job passed in both CI runs.
- CI and Release E7 report JSON artifacts are byte-identical; SHA-256 `8fa866c1a8aecaeae2eb3a0129962783fbf963c094f67eb8c3d2e64c74877a2a`.
- Final report retains per-world metrics: each of the four held-out worlds has prototype F1 0.941176, precision 1.0, coverage 0.944444, and zero false merges. Aggregate prototype F1 0.945223, recall 0.896135, coverage 0.944444, zero false merges; exact-signature baseline F1 0.0 and zero coverage; validation F1 1.0; uninformative abstentions 4/4.
- These results validate code head `1bd64b9...`. This evidence addendum and any subsequent documentation changes advance the branch head and therefore require another exact-head CI and Release Validation before formal acceptance.
- E7 remains **NOT ACCEPTED** because genuine independent human review and independent re-review are still outstanding.
