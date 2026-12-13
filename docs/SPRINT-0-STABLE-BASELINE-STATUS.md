# Sprint 0 stable-baseline consolidation status

Date: 2026-12-13\n\nFinal status: merged to main as PR #134. Main commit: dbfe9019b064be7f3d26e0fe8cc183470c5b1054. Fresh BRAIN-OS CI run #49080454112 and E2E Research Validation run #49080454134 both completed successfully.

## Scope

This consolidation branch is based directly on the existing `main`, and selectively adds the E2E research stack from E2E-4 through E2E-10.3, the shared `brain-os-v1/world-model` dependency required by E2E-4, the solution/mathematical roadmap, and the end-to-end agile roadmap. It does not import experimental branch commit histories or overwrite existing main work.

## Included research

- E2E-4, E2E-5, E2E-6: earlier self-discovery, causal learning and information-gain research required by subsequent experiments.
- Shared world-model source and evidence needed by E2E-4.
- E2E-7: nonlinear mechanism discovery.
- E2E-7.1: discriminative learning and selective retention.
- E2E-8: coupled causal discovery.
- E2E-9: autonomous relationship discovery.
- E2E-10, E2E-10.2 and E2E-10.3: hidden variables, partial observation, held-out validation, calibration, MNAR sensitivity and bounded Bayesian intervention selection.
- Existing main-branch code and workflows are retained unchanged.

## Consolidation-head validation

Exact integration head: `c1db3cb6c3e6774095197fda183170e3e27dce0e`.

- Existing BRAIN-OS CI: passed, Actions run #49080155468.
- Consolidated E2E research validation: passed, Actions run #49080155451.
- All eight package test suites passed: E2E-4, E2E-5, E2E-6, E2E-7, E2E-7.1, E2E-8, E2E-9 and E2E-10.
- All benchmark/validation commands exited successfully and produced retained evidence artifact #16661917165 (Actions run #49080152075).
- E2E-4's first integration attempt exposed its missing shared `world-model` dependency. The complete dependency was added and the subsequent exact-head E2E-4 test and benchmark passed.

## Empirical results and limitations retained

- E2E-4: 20-seed held-out discovered-model MAE 0.00312 (95% CI 0.00286–0.00337); 18 parameters versus 54 for the raw-sensor model; goal-distance reduction 99.86% on the synthetic task.
- E2E-5: active intervention passed its passive-control and transfer gates, but its active policy beat random on only 6/20 seeds. Do not claim superiority to random.
- E2E-6: information-gain policy beat random on 16/20 seeds and passed its declared gates.
- E2E-7: nonlinear model beat linear baseline and achieved mechanism F1 1.0, but its information-gain-vs-random gate failed (9/20 nonlinear wins vs random). Preserve this negative result; E2E-7 is not fully accepted.
- E2E-7.1, E2E-8 and E2E-9: all declared benchmark acceptance gates passed in retained 20/60-trial evidence.
- E2E-10 and E2E-10.2: unit tests, benchmark and held-out validation passed. E2E-10.2's 120-case held-out accuracy was 100%, but confidence ECE was 0.2084; retain the calibration limitation.
- E2E-10.3: calibration, MNAR sensitivity and Bayesian information-gain modules passed their declared synthetic pilot gates. On 1,200 final calibration cases, Brier improved from 0.19634 to 0.01467 (paired bootstrap 95% delta [-0.20073, -0.16318]); accuracy stayed 98.5%. MNAR sensitivity remained stable over the predeclared ±0.5 range. Equal-budget Bayesian policy error was 0.02899 versus random 0.02948 across 200 paired seed clusters (small advantage, finite hypothesis family only).

## Merge gate

PR #134 remains a draft consolidation candidate. Merge only after:
1. exact-head CI remains green on the final PR head;
2. benchmark artifacts are retained and reviewed;
3. E2E-5 and E2E-7 negative comparisons remain explicit and are not misrepresented;
4. the target `main` head remains the expected base, with no unrelated main work overwritten.

No experimental branch is force-pushed, deleted, or merged directly. Sprint 1 begins only after this consolidation is merged and a fresh CI run on the resulting `main` commit succeeds.
