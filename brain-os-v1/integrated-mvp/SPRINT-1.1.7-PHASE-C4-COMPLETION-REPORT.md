# Sprint 1.1.7 Phase C.4 — Completion Report

**Scope:** C.4.3 causal dependency discovery, C.4.4 compositional planning, C.4.5 held-out evaluation, C.4.6 methodology audit.

**Implementation branch:** `agi/sprint-1-1-7-phase-c4-3-through-c4-6`

**Pull request:** [#148](https://github.com/kjagan75/brain-os-cell-os1/pull/148)

**Benchmark evidence run:** [#49169586957](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49169586957) (all C.4-specific steps passed; overall run was superseded).\n\n**Full BRAIN-OS CI run:** [#49169805080](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49169805080) — completed successfully, including Sprint 1 integration/restart, shared-core validation and the integrated cognitive MVP.

## Delivered

- Evidence store records target location and visible pre-action context.
- Causal learner discovers prerequisites from matched interventions in the generated environment.
- Planner topologically orders learned action dependencies and abstains on cycles or invalid budgets.
- Planner enumerates alternative graph routes and selects the shortest candidate route.
- Three-rule composition tested: key → switch → lever.
- Frozen model restored in a separate Node.js process and verified by SHA-256.
- Machine-readable benchmark and audit retained as CI artifact `brain-os-phase-c4-compositional-evidence`.

## Benchmark design

- 16 training episodes from one fixed layout; 304 intervention records.
- Frozen model evaluated on 80 disjoint held-out seeds.
- Four topology generators: branched two-route, cyclic shared prerequisite, sequential rooms, conditional bridge.
- Three policies used the same maximum budget of 12 candidate actions per task:
  1. Learned compositional planner.
  2. Random candidate/action ordering.
  3. Shortest-path-distance-ordered intervention baseline.
- Paired bootstrap confidence intervals used identical held-out seeds.

## Results

| Policy | Success | Mean actions |
|---|---:|---:|
| Learned planner | 80/80 (100%) | 7.1125 |
| Random ordering | 15/80 (18.75%) | 11.5625 |
| Shortest-path-distance ordering | 15/80 (18.75%) | 11.5875 |

Paired success advantage of the learned planner over each baseline: **+81.25 percentage points**, bootstrap 95% CI **[72.5, 90.0] pp**.

Paired action difference:
- Versus random: **−4.45**, 95% CI **[−5.00, −3.8875]**.
- Versus shortest-path-distance ordering: **−4.475**, 95% CI **[−5.00, −3.9375]**.

Discovered dependencies:
- `key|interact → switch|activate`
- `switch|activate → lever|pull`

Persistence:
- SHA-256 before evaluation: `fa3a25143c4558dd869c834f0ef6759141e53a6b7d6c880f598baa39808cc6b4`.
- Separate-process restore and post-evaluation hashes matched exactly.
- No frozen-model writes were observed.

## Methodology audit

Passed:
- Training and held-out seed separation.
- Hidden program hash excluded from learner input.
- Paired same-seed comparisons.
- Equal maximum action budgets and per-policy budget compliance.
- Frozen model unchanged during held-out evaluation.
- Separate-process restore identity.
- Paired bootstrap interval integrity.

## Limitations

This result is limited to a finite symbolic task family with supplied object categories, entity references, visible state properties and node locations. Training used repeated episodes from one fixed layout; generalisation was measured on unseen seeds and four generated topology families.

The shortest-path comparator is topology-distance-ordered intervention selection, not a fully embodied navigation agent. The environment has no physical movement actions. Route enumeration was validated, but route choice does not yet constrain action execution.

This is evidence of learned symbolic causal composition and transfer within the benchmark—not evidence of general intelligence, open-world learning, raw sensory perception, language understanding or robotics.

## PR and merge policy

PRs **#146, #147 and #148 remain unmerged**. No merge was performed. C.4.3–C.4.6 gates passed and the full BRAIN-OS CI run #49169805080 completed successfully. PRs remain open and unmerged pending review.
