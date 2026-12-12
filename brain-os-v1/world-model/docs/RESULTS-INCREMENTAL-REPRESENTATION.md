# Incremental Representation Learning — Results

## Validation
- Integrated workflow: https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48873302597 — **success**.
- All existing EHN, chess, world-model and batch-representation tests/benchmarks passed.
- Incremental representation tests passed; 20 independent seeds, 700 training transitions and 250 held-out transitions per seed.
- Learner access: sequential current-sensor observations only (`x`). It receives no actions, next-state labels, hidden state, mixing matrix or held-out observations during representation fitting.

## Method and resource boundary
The learner updates an online mean and Welford covariance sufficient-statistics matrix once per observation. It retains a fixed 16-element mean and 16×16 covariance accumulator, not the 700 training rows. A small symmetric eigensolver materializes the final basis after the stream. This is a streaming-statistics PCA implementation, not an Oja neural update and not a novel BRAIN-OS learning rule. The downstream linear readout is fitted after the representation is frozen.

## Representation discovery

| Measurement | Streaming covariance PCA | Batch PCA | Matched random projection |
|---|---:|---:|---:|
| Components selected | **3 in all 20 seeds** | 3 in all 20 | matched at 3 |
| Explained variance | 98.7373% (95% CI 98.7113%–98.7633%) | same | — |
| Held-out reconstruction MSE | **0.0000295057** (95% CI 0.0000291609–0.0000298506) | 0.0000295057 | 0.00263655 (95% CI 0.00251196–0.00276114) |
| Training rows retained by representation learner | **0** | full training observations during fit | fixed projection only |

Streaming covariance PCA and batch PCA produce numerically equivalent bases and reconstruction error on this stationary, fixed-mixing world. The streaming learner uses fixed-size sufficient statistics and processes each training observation once.

## Held-out next-sensor prediction

Mean across 20 seeds; lower is better.

| Model | MAE | 95% confidence interval | RMSE |
|---|---:|---:|---:|
| Raw 16-sensor input | 0.005284803 | 0.005247163–0.005322443 | 0.006636155 |
| Batch PCA (3) | 0.005284641 | 0.005247045–0.005322237 | 0.006635939 |
| Streaming covariance PCA (3) | **0.005284641** | 0.005247045–0.005322237 | **0.006635939** |
| Random projection (3) | 0.012709845 | 0.011438730–0.013980961 | 0.017139585 |

The streaming representation matches batch PCA and raw-input prediction to numerical precision while using the same 112-parameter readout as batch PCA, versus 320 parameters for raw input (65% fewer). The random projection control remains substantially worse.

## Interpretation and limits
This validates a narrow engineering capability: a low-cost learner can infer a useful compact sensory subspace from a sequential stream while retaining only fixed-size sufficient statistics. It does not show that the representation is continually changing and immediately usable after each individual observation: the basis is materialized at the end of the stream. It also does not establish autonomous concept formation, causal discovery, temporal abstraction, broad transfer or AGI.

The current world is stationary and uses a fixed linear sensor mixture. The next decisive test is to change the sensor mapping and dynamics during experience, then measure how quickly the representation and downstream predictor adapt, what old knowledge is retained, and whether a second task can reuse the representation.

Preserve prior negative EHN findings; this experiment does not rehabilitate EHN-1.
