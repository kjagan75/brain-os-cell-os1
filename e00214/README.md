# E002.14 — Stale Knowledge Detection and Self-Correction

E002.14 tests whether an independent cell can detect when previously useful knowledge becomes stale, invalidate it, reopen learning and acquire a better hypothesis.

## Model

- Each cell privately learns in three recurring contexts.
- Each context appears in two visits. The default drifting environments change the action-reward mapping on the second visit.
- The misleading environment adds a temporary early reward bias to action 0 during the first visit.
- Cells form hypotheses by comparing a candidate action with an alternative using their own sampled outcomes.
- Accepted knowledge stores its action and expected outcome.
- The surprise-revalidation mode compares current outcomes with retained expectations. Repeated prediction errors invalidate the knowledge and reset local context learning so the cell can explore again.
- No peer communication, shared reward, central controller or LLM.

## Conditions

- `random`: random control.
- `local_ucb`: independent experience-based learning.
- `blind_retention`: retains and reuses accepted knowledge without surprise checks.
- `surprise_revalidation`: retains knowledge until repeated prediction errors trigger invalidation and relearning.

## Environments

- `stationary`: same context-to-reward mapping on both visits.
- `drifting`: context-to-reward mapping changes on the second visit.
- `drifting_misleading`: same drift plus misleading early evidence during the first visit.

The benchmark runs all four conditions over 25 common seeds in all three environments.

## Metrics

Mean expected reward and regret; hypothesis generation/testing/acceptance; retained-knowledge accuracy; surprise revalidations and invalidations; stale action use; false alarms; knowledge reuse; detection latency proxy.

## Run

```bash
npm --prefix e00214 test
npm --prefix e00214 start
```

Root commands: `npm run test:e00214` and `npm run e00214`.

## Limits

This is a synthetic contextual bandit with three recurring contexts and controlled reward drift. Prediction-error thresholds and empirical hypothesis margins are simplified mechanisms, not formal statistical tests. The simulator has oracle access only for evaluation. This experiment does not demonstrate biological equivalence, consciousness or general intelligence.
