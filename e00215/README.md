# E002.15 — Competing Hypotheses, Confidence Calibration and Selective Revalidation

E002.15 extends E002.14 from detecting stale knowledge to asking whether a cell can compare competing explanations, estimate confidence, distinguish drift from noise, and revise only the affected context.

## Model

- Five possible actions compete in each of three recurring contexts.
- Cells independently gather noisy outcomes and maintain sample counts and means for every action.
- The leading action is stored as a knowledge hypothesis together with its runner-up, evidence counts, estimated margin and confidence.
- Confidence is estimated from the reward margin relative to sampling uncertainty, then calibrated against whether the selected action is actually best in the simulator.
- Selective revalidation uses a block-level, two-sided cumulative prediction-error monitor that uses recent residual variance. It invalidates only the affected context after accumulated evidence crosses a threshold.
- After invalidation, that context alone is relearned; the other two context memories remain intact.
- No peer communication, shared reward, central controller or LLM.

## Conditions

- `random`: random control.
- `local_ucb`: independent online learning without retained context hypotheses.
- `blind_memory`: retains the first context hypothesis without drift detection.
- `selective_revalidation`: retains knowledge until accumulated evidence indicates a downward prediction shift, then resets only that context.
- `always_relearn`: discards context learning on every subsequent visit.

## Environments

- `stationary`: unchanged action-reward mapping.
- `noisy_stationary`: unchanged mapping with higher observation noise.
- `global_shift`: all three context mappings change on the second visit.
- `isolated_context_shift`: only the middle context changes.
- `transient_noise`: temporary high-noise burst in the first context, without a change in its underlying reward mapping.

The default benchmark compares all five conditions over 25 common seeds in all five environments.

## Metrics

Expected reward and regret; detected shifts; false alarms; context resets; stale action use; knowledge reuse; detection offset; mean confidence; observed accuracy; expected calibration error (ECE).

## Run

```bash
npm --prefix e00215 test
npm --prefix e00215 start
```

Root commands: `npm run test:e00215` and `npm run e00215`.

## Limits

This is a synthetic contextual bandit with five actions, three recurring contexts and controlled reward changes. The confidence estimate is a lightweight normal-approximation proxy, and the cumulative detector is a simple one-sided change monitor rather than a formal sequential hypothesis test. The simulator uses oracle knowledge only for evaluation. This does not demonstrate biological equivalence, consciousness or general intelligence.