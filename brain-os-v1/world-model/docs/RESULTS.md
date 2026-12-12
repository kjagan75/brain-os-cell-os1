# BRAIN-OS World-Model Test — EHN-1 Results

## Validation
- Full 20-seed workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48863097386 — success.
- Node.js 24; all EHN-1, chess, ablation and world-model tests passed.
- The full 20-seed benchmark completed in CI. The run log contains every per-seed MAE/RMSE result.
- Each seed used 500 regime-1 training transitions, 200 held-out transitions, 100 intervention probes and a 200-transition regime-2 stream. EHN variants were then adapted on the first 100 regime-2 transitions and evaluated on the next 100, with retention checked on the original held-out set.

## Aggregate MAE (20 independent seeds; lower is better)

| Model | Held-out | Intervention | Regime 2 before adaptation | Regime 2 after adaptation |
|---|---:|---:|---:|---:|
| Persistence | 0.12760 | 0.23961 | 0.20018 | — |
| Online linear | **0.07979** | **0.07951** | **0.07410** | — |
| Online polynomial | 0.08174 | 0.08326 | 0.07797 | — |
| EHN-1 dynamic | 0.10914 | 0.16541 | 0.12945 | 0.13814 |
| EHN stateless ablation | 0.10076 | 0.15307 | 0.11947 | 0.12173 |

95% confidence intervals:
- Linear held-out: 0.07563–0.08394; intervention: 0.07714–0.08188.
- EHN dynamic held-out: 0.10476–0.11352; intervention: 0.16117–0.16965.
- EHN stateless held-out: 0.09630–0.10522; intervention: 0.14960–0.15653.
- EHN dynamic regime-2 after adaptation: 0.13287–0.14341.
- EHN stateless regime-2 after adaptation: 0.11663–0.12684.

## Resource observations
- EHN architecture: 49 joint state/action tile neurons × 41 output neurons = 2,009 plastic synapses/parameters.
- Mean per-seed benchmark wall time: 54.68 ms (95% CI 49.26–60.09 ms) on the GitHub-hosted runner.
- Mean observed heap delta: approximately 3.76 MB. This is a coarse process heap delta, not a peak-memory or deployment benchmark.

## Interpretation — no EHN advantage demonstrated

The EHN predictor is genuinely connected to the prediction path: its HybridNeuron membrane/threshold/adaptation/refractory behaviour produces output spikes, while bounded PlasticSynapse weights are changed by local pre/post traces. The stateless comparison uses the same fixed tile representation, topology, synapse count and local association update, but decodes weight scores without neuron dynamics.

The result is negative for the current EHN design:
1. Online linear learning is clearly best on all three pre-adaptation tests.
2. EHN dynamics are worse than the matched stateless ablation on held-out, intervention and regime-switch prediction.
3. The current EHN adaptation stage does not recover the gap; the regime-2 after-adaptation MAE remains higher for dynamic EHN than for stateless.
4. The stateless associative model does beat persistence, so local experience-based association is useful in this narrow task. That does not establish a benefit from neuron dynamics.

Therefore, this benchmark does NOT support a claim that EHN-1 improves prediction or that the mathematical model is superior to conventional learning. The predeclared neuron-advantage criterion failed. Keep the result as a valid negative experiment; do not tune parameters against these held-out results and then report the same split as independent evidence.

## Critical limitation

The model does not autonomously invent its representation. It is given a hand-designed 7×7 joint state/action tile encoding and a 41-bin output code. This is a small online associative system using local plasticity, not a demonstration of representation discovery, general intelligence or AGI. A subsequent experiment must test representation learning on a new encoding/task and compare against equally resourced conventional models.

## Next scientific step

Do not add more EHN complexity yet. First investigate why the simple linear learner wins and why the dynamic model underperforms its own stateless ablation. A fair next increment should compare learned versus fixed representations and include a capacity-matched conventional nonlinear learner. Preserve this negative result and all existing branches; no merge to main without explicit approval.
