# Persistent Representation Adaptation — Test Protocol

## Question
Can one learner adapt to a simultaneous sensor remapping and dynamics shift while preserving its existing model state, without rebuilding the representation or predictor at checkpoints?

## Compared systems
1. **Frozen:** regime-A PCA and readout are never updated.
2. **Checkpoint refit:** the established baseline; fit a fresh streaming-covariance PCA and readout from each regime-B prefix (50/100/200/400 transitions).
3. **Persistent:** initialize from the regime-A PCA/readout once, then process each regime-B transition exactly once. Update the running mean, Oja subspace and normalized-LMS readout in place. No reset, replay, batch refit or retained observation rows.

## Protocol
- 20 deterministic seeds.
- 700 regime-A training transitions.
- 400 regime-B adaptation transitions.
- 250 held-out transitions per regime.
- Checkpoints at 50, 100, 200 and 400 observations.
- Report held-out B MAE for adaptation and held-out A MAE for retention.
- The held-out sets are never passed to any learner update.

## Interpretation constraints
This tests a conventional online subspace update (Oja) plus an online linear readout (normalized LMS). It is a persistent online-learning baseline, not a novel BRAIN-OS learning principle. Oja's basis is fixed-rank and its components can rotate; the readout is updated concurrently to track that change. A successful result only establishes performance in this controlled synthetic world. Compare both new-regime learning and old-regime retention; do not report adaptation alone.

## Reproduction
From `brain-os-v1/world-model`:
```sh
npm test
npm run representation:persistent
```
