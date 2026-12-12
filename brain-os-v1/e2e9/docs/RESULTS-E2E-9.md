# E2E-9 — Validation Results

## Exact-head validation
- CI run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49042193369
- Commit validated: `f8a8ebd6e23bdad291904387c3a52c85374f9453`
- Automated tests: 5/5 passed.
- Benchmark: 20 deterministic trials.
- All seven predeclared acceptance gates passed.

## Aggregate results

| Metric | Result |
|---|---:|
| Initial directed graph precision | 1.000 (100%) |
| Initial directed graph recall | 1.000 (100%) |
| Initial true-edge coefficient MAE | 0.00011285 |
| Correctly localised B -> D change | 20/20 (100%) |
| Post-change true-edge coefficient MAE | 0.00011808 |
| Post-change graph precision | 1.000 (100%) |
| Post-change graph recall | 1.000 (100%) |
| Maximum unchanged-edge stored-state drift | 0 |
| Candidate directed pairs tested | 12/12 |

## Interpretation
The learner was given four variable labels and an intervention interface, but not the hidden graph or coefficients. It tested the 12 possible directed pairs using paired source interventions while clamping other non-target variables. In this specified linear acyclic world, that intervention protocol isolated direct effects and recovered the four-edge graph. After the B -> D coefficient changed, the learner identified that edge and selectively updated it while retaining the other edge estimates.

## Important limitations
- The four-variable candidate set and intervention interface are supplied.
- All 12 possible directed pairs are tested. The selection policy prioritises untested pairs with seeded tie-breaking; this is systematic coverage, not an experimentally demonstrated information-optimal strategy.
- The world is synthetic, fully observed, linear and acyclic, with no latent confounders.
- The controlled intervention interface permits clamping non-target variables. Real systems may not permit this.
- No open-world variable discovery, nonlinear/latent causal inference, transfer, real-world robustness, or AGI claim is established.
