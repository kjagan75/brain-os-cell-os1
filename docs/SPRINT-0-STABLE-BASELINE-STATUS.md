# Sprint 0 stable-baseline consolidation status

Date: 2026-12-13

## Scope

This consolidation branch is based directly on the existing `main` head and selectively adds the E2E research stack from E2E-4 through E2E-10.3, the solution/mathematical roadmap, and the end-to-end agile roadmap. It does not import the experimental branch's full commit history, overwrite existing `main` work, or merge any stacked experiment branch wholesale.

## Preserved research

- E2E-4, E2E-5, E2E-6: earlier self-discovery, causal learning and information-gain research required by the subsequent experiments.
- E2E-7: nonlinear mechanism discovery.
- E2E-7.1: discriminative learning and selective retention.
- E2E-8: coupled causal discovery.
- E2E-9: autonomous relationship discovery.
- E2E-10, E2E-10.2 and E2E-10.3: hidden variables, partial observation, held-out validation, calibration, MNAR sensitivity and bounded Bayesian intervention selection.
- Existing main-branch work and workflows remain untouched.

## Validation truth

- E2E-7's latest recorded exact-head workflow did **not** pass all predeclared benchmark acceptance gates. Its test job and benchmark executed, but the workflow conclusion was failure. Preserve this negative result; do not describe E2E-7 as fully accepted.
- E2E-7.1, E2E-8, E2E-9 and E2E-10 / E2E-10.2 / E2E-10.3 have successful exact-head checks on their respective recorded commits.
- PR #132 exact-head CI passed on commit `566b1b5c473e0e6762a6004feda4376c50f82472` (Actions run #49077790373).
- PR #133 is documentation-only and its solution/roadmap content is included here.
- The integration workflow runs unit/integration tests for all eight experiment packages and retains benchmark outputs, including failures, as evidence. Passing tests do not erase or override a historical benchmark-gate failure.

## Merge gate

This branch is a consolidation candidate, not yet the stable main branch. Merge only after:
1. the integration PR exact-head CI succeeds;
2. all benchmark artifacts are inspected and any newly exposed regression is addressed or explicitly documented;
3. the known E2E-7 negative gate remains visible and is not misrepresented;
4. the target main head is still the expected base, with no unrelated main work overwritten.

No experimental branch is force-pushed, deleted, or merged directly. Sprint 1 begins only after the consolidation PR is merged and a fresh CI run on the resulting `main` commit succeeds.
