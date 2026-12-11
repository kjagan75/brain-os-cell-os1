# BRAIN-OS World-Model Test — Initial Baseline Results

## Validation
- GitHub Actions run: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48861241596 — success.
- Node.js 24.
- EHN-1 tests, chess tests, chess ablation, world-model tests, and world-model baseline demo all passed.
- World-model smoke run: 500 training transitions; 200 held-out transitions; 100 intervention probes; 200 regime-switch probes.
- This is one deterministic seed, not the final 20-seed experiment.

## Baseline metrics

MAE (lower is better):

| Model | Held-out | Intervention | Regime 2 without retraining |
|---|---:|---:|---:|
| Persistence | 0.13053 | 0.23545 | 0.18380 |
| Online linear | 0.06734 | 0.08150 | 0.06702 |
| Online polynomial | 0.06925 | 0.08688 | 0.07092 |

The online linear model substantially improves on persistence. The polynomial feature model did not beat the linear model in this smoke run; its current feature set and online update rule have not earned a complexity advantage.

## Interpretation

This validates the environment generator, data separation, evaluation harness and baseline implementations. It does NOT validate the EHN-1 mathematical model as a predictive learner: EHN-1 has not yet been connected to the world-model prediction path. No neuron superiority claim is justified.

The first useful signal is that the task is not trivial for persistence and that a simple linear learner already performs materially better. The next test must determine whether the EHN-1 dynamics and local plasticity add value beyond that baseline and beyond a strong nonlinear baseline.

## Next gate

Implement:
1. An EHN-1-driven predictor whose spikes/synapses directly determine next-state prediction.
2. A matched stateless ablation.
3. Online adaptation after the hidden regime switches.
4. 20 independent seeds with per-seed MAE/RMSE, mean, standard deviation and confidence intervals.
5. CPU time, heap and parameter counts.

Do not merge or alter main before explicit approval.

## Scientific boundary

The hidden generator is known to the evaluator but not passed to the learner. The learner receives a supplied scalar state/action interface. Passing would establish narrow system-identification and prediction ability, not autonomous representation discovery, sensory grounding, biological equivalence or AGI.
