# E2E-8 — Validation Results

## Status
Validated on the exact branch head with GitHub Actions run 14.

- Commit: `43605b00ed9ae713ad196c17e3de1c09c466abdb`
- CI: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49041783397
- Result: 5/5 automated tests passed; benchmark completed; all 5 scientific gates passed.
- Benchmark: 20 deterministic trials; 8 targeted post-change interventions per trial.
- Evidence artifact: uploaded by the workflow as `e2e8-coupled-causal-evidence`.

## Aggregate metrics

| Metric | Result |
|---|---:|
| Mean absolute pre-change A -> B coefficient error | 0.00840854 |
| Pre-change held-out C MAE | 0.00098981 |
| Correct B -> C localisation | 20/20 (100%) |
| Selective post-change C MAE | 0.00102733 |
| Global-reset post-change C MAE | 0.10014462 |
| No-adaptation post-change C MAE | 0.64222658 |
| Selective improvement over global reset | 98.974% lower MAE |
| Maximum preserved A -> B coefficient drift | 0 |
| Maximum preserved A -> C coefficient drift | 0 |

## Gate outcomes

1. Pre-change A -> B coefficient error < 0.02 and C held-out MAE < 0.02: PASS.
2. Correctly localise B -> C in at least 18/20 trials: PASS (20/20).
3. Selective post-change C MAE < 0.03: PASS.
4. Selective C MAE at least 50% lower than global reset: PASS (98.974%).
5. Preserve unaffected A -> B and A -> C coefficients within 1e-12: PASS (zero measured drift).
6. Automated tests and evidence retention: PASS.

## Interpretation
In this controlled three-variable linear world, the learner estimated the supplied relationship structure from data, then used interventions varying B while fixing A=0 to isolate the changed B -> C coefficient. Selective update retained the two unaffected coefficients and achieved substantially lower held-out C error than rebuilding the model from the same eight targeted observations.

The raw B output includes an exogenous disturbance, so raw B prediction MAE from A alone is not used as a model-accuracy gate. The structural A -> B coefficient is evaluated directly.

## Limitations
- The variable set and candidate linear relationship structure are supplied; this is not open-ended graph-structure discovery.
- The world is synthetic, linear, small, and fully observed.
- The shift is a single known-type coefficient change, not arbitrary real-world drift.
- The intervention design is specified by the experiment; automatic search over arbitrary interventions remains future work.
- No nonlinear, noisy-sensor, hidden-confounder, broad-transfer, CPU/RAM/energy, or AGI claim is established.
