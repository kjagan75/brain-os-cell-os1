# E7.17 — Internal Review Record

**Review type:** Internal implementation-side review; this is not an external independent review.  
**Review scope:** Open-world prototype learner, partial-evidence aggregation, split discipline, evaluator isolation, replay handling, tests and report semantics.  
**Decision:** E7 remains not accepted pending genuine independent review and exact-head validation.

## Findings and corrective actions

| ID | Severity | Finding | Action / status |
|---|---|---|---|
| E7.17-RV-01 | High | A repeated observation ID with altered content could otherwise add contradictory evidence to an entity profile. | Fixed. Identical replay content is idempotently ignored; altered content under the same episode/observation ID is rejected. Regression test added. |
| E7.17-RV-02 | Medium | Repeated views could overweight an attribute if support were counted per frame rather than per entity. | Prototype support is computed from one aggregated profile per episode-scoped tracking token; repeated values do not inflate entity support. |
| E7.17-RV-03 | High | A partial exact-signature baseline can fragment a family when nuisance features or masks differ. | Added an explicit exact-signature comparator and an unlabeled shared-feature prototype method. Report includes raw pair denominators, precision, recall, F1, coverage, false merges and abstentions. |
| E7.17-RV-04 | High | Weak evidence could force a family assignment based on a common background feature. | Classification requires minimum matching evidence and a score margin. Four deliberately uninformative held-out entities abstain (4/4). |
| E7.17-RV-05 | Medium | Contradictory evidence could contaminate a prototype. | Per-entity conflicting feature values are marked contested and excluded from stable profiles. Regression test added. |
| E7.17-RV-06 | Medium | Train/test leakage could inflate transfer claims. | Four disjoint train, validation and test world sets are used, with 72 entities in each. Evaluator labels remain in a separate map and are not passed to learner functions. |

## E7.17 measured evidence

The report was generated and inspected on code head `c69539d0bc4ac25d610f3e3fb7099da0a24d4b3e`:

- Prototype transfer: 742 true-positive pairs, 0 false-positive pairs, 86 false-negative pairs; precision 1.0, recall 0.896135, F1 0.945223.
- Coverage: 68/72 = 0.944444. Four uninformative held-out entities abstained.
- Exact-signature baseline: 0 assigned entities, coverage 0, F1 0.0. This is a deliberately weak comparator under compositional feature variation; it is not the only baseline needed for acceptance.
- Validation transfer: 72/72 assigned; precision/recall/F1 1.0.
- Split integrity: 4/4 train, 4/4 validation and 4/4 test worlds; 72 entities in each partition; disjoint world IDs and entity refs.

## Limitations retained

1. Synthetic scalar attributes and deliberately recurring family-marker values; no semantic concept invention.
2. Latent family-generating rules are shared across splits. Disjoint world identity is not the same as a new semantic domain.
3. The prototype learner is a bounded similarity heuristic, not a causal, relational or general-purpose world model.
4. Novel test feature keys are ignored unless they recur in training; their meaning is not inferred.
5. The exact-signature baseline has zero coverage, so the improvement is task-specific. Stronger baselines (including nearest-neighbour and calibrated selective classifiers) and distribution-shift tests are still needed.
6. No evidence here establishes natural-world transfer, calibrated probabilities, autonomous agency or AGI.

## Validation status

- BRAIN-OS CI E7 job passed on code head `c69539d0bc4ac25d610f3e3fb7099da0a24d4b3e`; the E7.17 report artifact was downloaded and inspected.
- Full exact-head BRAIN-OS CI and Release Validation are required after this review/documentation update.
- E7.17 has not received a genuine independent human review. This record must not be counted as independent sign-off.

## Governance

- PR #286 is merged into `e6-unfamiliar-environments` at `07fae8d72a4ca6b8aa1b78bbb5a7accc8e2b2637`.
- PR #287 is the E7.17 follow-on and remains draft/unmerged.
- No merge of PR #287, no protected-branch mutation and no change to `main` is authorised.
- Formal E7 acceptance and E8 entry remain blocked until a genuine independent reviewer assesses the code and evidence, findings are resolved, an independent re-review is recorded, and exact-head CI plus Release Validation pass.


## Exact-head validation addendum (code head before this addendum)

- Code head: `1bd64b908cbe03f3602657d35c70bbbe2dd7d5aa`.
- BRAIN-OS CI push run `50326190619`: success; E7 job passed.
- BRAIN-OS CI pull-request run `50326203178`: success; E7 job passed.
- BRAIN-OS Release Validation run `50326190702`: success.
- CI and Release E7 report artifacts are byte-identical; SHA-256 `8fa866c1a8aecaeae2eb3a0129962783fbf963c094f67eb8c3d2e64c74877a2a`.
- Each of the four test worlds independently produced F1 0.941176, precision 1.0, coverage 0.944444 and zero false merges. Aggregate prototype F1 0.945223, recall 0.896135, coverage 0.944444, zero false merges; validation F1 1.0; exact-signature baseline F1 0.0 and zero coverage; uninformative abstentions 4/4.
- This validates the code head above. This review-record update advances the branch head and requires a fresh exact-head CI and Release Validation.
- Independent human review remains outstanding; this internal review is not an independent sign-off.


## E7.19 benchmark-integrity addendum

A subsequent adversarial review identified a material limitation in the E7.17 generator: recurring values of the form `class-<family>-marker-<n>` directly encoded family identity in learner-visible facts. The E7.17 result must therefore be interpreted as recognition of a family-coded synthetic signature, not as evidence of semantic concept discovery or strong open-world generalisation. The exact-signature baseline also had zero coverage and was not a sufficient comparator.

E7.19 adds a separate corrected benchmark in `e7/src/e7-19-benchmark-integrity.mjs`, with tests in `e7/test/e7-19-benchmark-integrity.test.mjs` and protocol in `e7/E7_19_BENCHMARK_INTEGRITY.md`. It uses reusable compositional attributes, holds one combination out of training, includes single-cue and all-abstain controls, and reports unknown-composition abstention separately. The prior E7.17 metrics are retained as historical results but are not used to satisfy the E7.19 generalisation gate.

This addendum is an internal correction record, not an independent review. Exact-head validation and genuine independent review remain mandatory.
