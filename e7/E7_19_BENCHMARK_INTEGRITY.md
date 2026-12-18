# E7.19 — Benchmark Integrity and Open-World Generalisation Corrections

**Status:** implementation candidate; exact-head validation and independent review pending.  
**Base:** `e6-unfamiliar-environments`.  
**Scope:** benchmark correction and evidence strengthening only. E8 is not authorised.

## Why this correction is required

The E7.17 synthetic generator used recurring values such as `class-0-marker-0`. Although evaluator labels were not passed to the learner, the feature values themselves encoded the family identity. The old transfer score therefore demonstrated recognition of a family-coded synthetic signature, not robust concept discovery. Its exact-signature baseline also had zero coverage, making it too weak as the sole comparator.

E7.19 retains the E7.17 learner unchanged and adds an adversarial benchmark that does not contain family-specific marker attributes.

## Frozen compositional task

- Concepts are defined by conjunctions of three reusable attributes: geometry, motion and response.
- Four concepts use the codewords `000`, `011`, `101` and `110`. Each value of each attribute occurs in exactly two concepts; no single attribute value identifies a concept.
- Only the first three combinations occur in training. The fourth combination is absent from training and appears in validation and test as an unknown composition.
- Each world has six entities per concept and two partial observations per entity. Stable evidence is aggregated by opaque episode-scoped tracking tokens.
- Test evidence includes a controlled contradictory motion observation; contested evidence is excluded by the existing learner.
- Eight deliberately uninformative known-concept test entities have all three semantic cues removed. They must be abstained from.
- Eight deterministic worlds are used in each of training, validation and test (24 disjoint worlds total). World seeds, split names and evaluator concept labels are not included in learner-visible frames.

## Comparators and reporting

The report includes:
- E7 prototype transfer on known concepts, with pairwise precision, recall, F1, coverage and raw TP/FP/FN counts.
- A single-cue baseline for each of the three attributes.
- Three pairwise-conjunction baselines (geometry+motion, geometry+response, motion+response) to test whether simple two-feature matching explains the result.
- Exact-signature baseline, explicitly reported with its coverage (not treated as sufficient by itself).
- All-abstain baseline.
- Unknown-composition abstention reported separately from known-concept F1.
- Per-world metrics and input-order permutation checks.

## Acceptance gates

1. No family-coded marker names or evaluator concept labels appear in learner inputs.
2. Every individual feature value is reused by two concepts.
3. Train/validation/test world identities are disjoint.
4. Known-concept transfer has zero false merges and exceeds every single-cue baseline; pairwise-conjunction baselines are reported explicitly and no superiority over them is assumed.
5. The held-out fourth composition is abstained from in every test case; it is not misrepresented as successfully learned.
6. All eight uninformative known-concept examples are abstained from.
7. Forward and reversed frame orders produce identical metrics.
8. E7 tests, BRAIN-OS CI and Release Validation pass on the exact final commit.
9. A genuine independent reviewer assesses the benchmark design, code, tests and report. Author self-review is not independent approval.

## Explicit non-claims

This benchmark evaluates synthetic compositional attribute recognition and safe abstention. It does not demonstrate semantic grounding, synonym understanding, concept invention, causal discovery, natural-world transfer, autonomous agency or AGI. The fourth concept is deliberately held out and the expected correct behavior is abstention, not successful discovery.

## Governance

No changes are made to E5/E6 behavior or the shared cognitive core. No additional GitHub workflow is introduced. No merge, E7 closure or E8 work is authorised by this implementation milestone.
