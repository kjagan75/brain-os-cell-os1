# E2E-10.3 Pilot Results — Calibration, MNAR and Bayesian Intervention Selection

Run: GitHub Actions #49077614316  
Validated PR head: `a2778cf11a450ded1bb80d0ee2b73d54698125b2`  
Workflow: E2E-10 Hidden Variables and Partial Observations  
Artifact ID: `16661170008`  
Date: 2026-12-13

## CI status

- Unit/integration tests: 24 passed, 0 failed.
- Existing E2E-10 benchmark and gates: passed.
- Existing E2E-10.2 held-out validation: passed.
- E2E-10.3 calibration/MNAR/Bayesian experiment runner: passed.
- Machine-readable experiment evidence retained as the workflow artifact.
- No merge performed. PR #132 remains draft.

## A — Confidence calibration

Protocol:
- Calibration seeds: 2001–2200.
- Final evaluation seeds: 3001–3200.
- Three existing worlds, primary MCAR_15 condition.
- Baseline stratum: 600 interventions, noise scale 1.
- High-noise stress stratum: 120 interventions, noise scale 5.
- 1,200 calibration cases and 1,200 final cases. Calibration mapping is fitted only on calibration cases.

| Metric | Raw confidence | Isotonic calibrated |
|---|---:|---:|
| Brier score | 0.196341 | 0.014666 |
| ECE | 0.231587 | 0.001544 |
| Accuracy | 98.50% | 98.50% |

Calibration set: 1,180 correct / 20 incorrect. Final set: 1,182 correct / 18 incorrect.

Paired bootstrap Brier difference (calibrated minus raw): -0.181675; 95% interval [-0.200729, -0.163184]. The predeclared proper-score criterion passes on this bounded synthetic task.

Difficulty-stratum note: the baseline stratum alone produced no classification errors; the high-noise stress stratum produced 18 final errors. The calibration claim depends on including the predeclared stress stratum and must not be generalized to arbitrary real-world data.

## B — MNAR missing-outcome robustness

Sensitivity protocol: pattern-mixture delta for missing outcomes independently varied from -0.5 to +0.5 in each intervention arm; effect threshold 0.35. Results below average 200 evaluation seeds per world/condition.

| World / condition | Mean observation rate, X=-1 | Mean observation rate, X=+1 | Mean complete-case bias | Robust conclusion rate |
|---|---:|---:|---:|---:|
| DIRECT / MCAR_15 | 0.852 | 0.849 | -0.0002 | 100% |
| DIRECT / VALUE_DEPENDENT_15 | 0.882 | 0.882 | -0.0165 | 100% |
| LATENT_CONFOUNDING / MCAR_15 | 0.851 | 0.849 | -0.0015 | 100% |
| LATENT_CONFOUNDING / VALUE_DEPENDENT_15 | 0.915 | 0.913 | -0.0051 | 100% |
| HIDDEN_MEDIATION / MCAR_15 | 0.849 | 0.849 | -0.0022 | 100% |
| HIDDEN_MEDIATION / VALUE_DEPENDENT_15 | 0.910 | 0.912 | -0.0188 | 100% |

No case in this bounded sensitivity grid changed its classification. The implementation still returns sensitivity-dependent / undetermined when the declared grid crosses the decision boundary; this behavior is covered by a synthetic unit test.

This does not identify arbitrary MNAR mechanisms or establish point identification in real data. The delta range and synthetic outcome family are assumptions, not facts learned from observations.

## C — Bounded Bayesian information-gain selector

Protocol:
- Hypotheses: DIRECT, LATENT_CONFOUNDING, HIDDEN_MEDIATION.
- Candidate doses: -1, 0, +1.
- Seeds: 4001–4200.
- Three worlds × two missingness conditions × 200 seeds = 1,200 cases per policy.
- 600 interventions per case; 720,000 total interventions per policy.
- Expected posterior entropy reduction includes the probability of a missing outcome.
- Posterior updates use only assigned dose and observed/missing outcome.
- Random and Bayesian policies use the same candidate set and equal intervention budgets.

| Metric | Random | Bayesian information gain |
|---|---:|---:|
| Classification accuracy | 100% | 100% |
| Mean absolute effect error | 0.029482 | 0.028988 |
| Mean posterior Brier score | 0 | 0 |
| Mean posterior ECE | ~0 | ~0 |
| Mean interventions at -1 | 200.422 | 213.180 |
| Mean interventions at 0 | 199.628 | 174.088 |
| Mean interventions at +1 | 199.950 | 212.732 |

Paired seed-cluster mean error difference (random minus Bayesian): +0.000494; 95% t interval [+0.000182, +0.000807], based on 200 independent seed clusters.

The expanded comparison continues to favour Bayesian selection on effect error. The absolute improvement remains small (about 1.7% relative to the random-policy error). This is evidence for this supplied finite hypothesis family only, not a general claim that active learning beats random experimentation. Posterior classification was perfect in this finite evaluation set; probability calibration outside this known family remains untested.

## Acceptance and limitations

- Seed separation, all six MNAR reporting cells, equal policy budgets and the neutral-dose candidate invariants passed.
- Calibration class-diversity and paired Brier improvement gates passed with the difficulty-stratified split.
- MNAR sensitivity results are retained; all six cells are reported.
- Bayesian policy's paired error interval favours it slightly; the effect size is small.
- The model family, noise assumptions, and intervention interface are supplied. This is not open-world causal discovery or AGI.
- E2E-10 v0.1 and E2E-10.2 source and historical evidence remain unchanged.
- PR #132 and PR #133 are not merged; main is untouched.
