# E7.16 — Internal Review Record (not independent sign-off)

**Reviewed head at start:** `f2ae0d09e316e4ba88a240e0bee440dcf5da50e8`  
**Review scope:** E7.9–E7.15 implementation, benchmark semantics, evidence contracts, exploration controls, workflow validation and governance.  
**Reviewer status:** Internal implementation-side review only. No external independent reviewer has been supplied or has submitted a review.  
**Decision:** E7 is not accepted. The changes below are corrective hardening, not formal E7 closure.

## Findings and actions

| ID | Severity | Finding | Action / status |
|---|---|---|---|
| E7-RV-01 | High | E7.15 called eight repeated synthetic worlds "held-out" even though it trained/evaluated over the same population; E5 was also updated online across that population. This did not constitute a disjoint train/test generalisation experiment. | Corrected the pooled benchmark field names, gate and limitations. Added a separate 4-world training / 4-world held-out transfer check with frozen training signatures and explicit disjointness. It transfers to 24 unseen entity instances across four unseen world identities, but the test repeats the same feature keys/values and E7 ties exact-signature baseline F1=1.0; this is limited signature transfer, not novel-property or semantic generalisation. |
| E7-RV-02 | High | Relation evidence treated every status other than `absent` as `present`, silently converting malformed or unknown statuses into positive evidence. | Fixed: only `present` or `absent` are accepted when status is supplied; malformed statuses and non-array relation collections fail closed. Added regression tests. |
| E7-RV-03 | Medium | Attribute induction silently ignored malformed fact objects/statuses and invalid present values, which could conceal corrupt evidence. | Fixed: fact states must be `unknown`, `present` or `absent`; present values must be scalar; absent facts cannot carry values. Added regression tests. |
| E7-RV-04 | Medium | The active exploration comparison used one fixed hand-authored candidate permutation as its "random" baseline. | Replaced with 128 seeded independent candidate draws per branch. The first seed-stride choice accidentally repeated the same candidate per branch; CI exposed it, and the stride was corrected so trial indices vary. The rerun must confirm the corrected distribution. This remains a narrow synthetic task. |
| E7-RV-05 | Medium | E7.15 relation patterns group nodes by outgoing relation-type multisets; they do not establish semantic relation understanding or rich graph-isomorphism discovery. | Limitation retained. A code-path defect was also found: relations addressed by frame-local entity IDs were dropped whenever the entity had a tracking token. Fixed by resolving both local IDs and opaque tokens; regression test added. Broader graph-structure evaluation remains open. |
| E7-RV-06 | High | The attribute inducer ties an exact key-value signature baseline (F1 1.0); no evidence shows it outperforms this simpler method. | No superiority claim is made. A harder benchmark with partial/noisy evidence and held-out novel combinations remains required before claiming useful abstraction advantage. |
| E7-RV-07 | High | Temporal memory's conservative abstention has low coverage in the earlier drift/replay benchmark, while deduplicated majority performs strongly. | Existing results and caveat retained. Coverage/risk trade-off needs broader calibration and baselines before closure. |

## Corrective commits

- `24b53da` — strict relation/attribute evidence validation and correction of E7.15 benchmark claims.
- `c154bc1` — regression tests for invalid relation status, malformed facts and explicit unknown facts.
- `ce80dca` — repeated seeded random exploration baseline.
- `9f96db2` — assertions for the new exploration baseline and corrected benchmark contract.
- `7ee6f61` — corrected a seed-stride defect exposed by CI; the prior stride was a multiple of eight and therefore did not vary the sampled candidate across trials.
- `d3c5a07` / `f4b0156` — fixed and tested relation lookup by frame-local entity ID when opaque tracking tokens are also present.
- `a1e587e` / `e4058bc` / `61bc8f0` — added a disjoint 4-world/4-world frozen-signature transfer evaluation and regression assertions; it explicitly reports parity with the exact-signature baseline.
- `83d9326` — aligned held-out signature encoding with the training prototype representation.

## Remaining acceptance blockers

1. External independent review of E7.9–E7.15 is still outstanding. Internal review is not independent sign-off.
2. A genuine disjoint train/validation/test experiment for novel feature combinations, missing/noisy attributes and distribution shift is still needed. The new 4/4 split only tests transfer of repeated exact signatures.
3. E7 abstraction still ties the exact-signature baseline on its current task.
4. Temporal selective coverage and state-drift resolution need stronger evaluation.
5. Relation induction and active exploration remain narrow synthetic demonstrations.
6. Exact-head BRAIN-OS CI and Release Validation passed on `d82ac83eb5b774e6d0fc94b0b1773970716d398d` (runs `50318952646` and `50318952592`); E7 suite passed 76/76; CI/Release report JSON matched byte-for-byte (SHA-256 `e342d91008e2786b917c34e074caad0156512839655058a111badd3c2d08a593`). The subsequent review-status documentation commit requires a fresh exact-head validation.

## Governance

- Continue only on `e7-progressive-partial-observability`.
- Do not merge PR #286, change protected branches, or modify `main`.
- Request an external review only after the user supplies an independent GitHub username or team slug.
- E7 acceptance and E8 entry remain blocked until the review, fixes, re-review and exact-head validation gates pass.


## Validation evidence (pre-final documentation update)

- BRAIN-OS CI: [run 50318952646](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50318952646) — success on `d82ac83eb5b774e6d0fc94b0b1773970716d398d`.
- BRAIN-OS Release Validation: [run 50318952592](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/50318952592) — success on the same head.
- E7 suite: 76 passed, 0 failed.
- CI and Release E7 report artifacts matched byte-for-byte; SHA-256 `e342d91008e2786b917c34e074caad0156512839655058a111badd3c2d08a593`.
- The next documentation-only commit changes the branch head and therefore requires a new exact-head validation before formal acceptance.


## Status reconciliation (18 December 2026)

The governance statements above were written before PR #286 was merged. PR #286 was subsequently merged into `e6-unfamiliar-environments` at merge commit `07fae8d72a4ca6b8aa1b78bbb5a7accc8e2b2637`. The merge does not change the recorded internal-review status: E7 is not formally accepted, no external independent review is recorded, and E8 remains blocked. E7.17 follow-on work is tracked separately in `E7_17_INTERNAL_REVIEW.md` and PR #287, which remains unmerged.
