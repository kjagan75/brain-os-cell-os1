# BRAIN-OS E2E-2 — Autonomous Representation Adaptation

**Status:** Protocol frozen before confirmatory execution.  
**Baseline:** E2E-1 Key/Lock remains unchanged on `brain-os-key-lock-e2e-v0-1`.  
**Implementation branch:** `brain-os-e2e-2-representation-adaptation`.

## Research question

Can the existing learner recover a previously learned binary relation after the same latent inputs are moved to a new, unknown sensor-channel arrangement, using feedback and without receiving the channel mapping or semantic labels?

This tests adaptation within the existing fixed pairwise feature grammar. It does **not** test arbitrary feature invention or unrestricted semantic representation.

## Frozen environment and protocol

- Four key identities and four lock identities; target is equality of their least-significant identity bits.
- Stage A uses the original E2E-1 sensor mapping. Train on the same 12 pairings as E2E-1 for 20 deterministic feedback passes (240 updates).
- Stage B applies a deterministic, seed-specific permutation of all eight sensor channels. The permutation is generated independently for each seed and is not passed to the learner.
- Stage B adaptation feedback is restricted to eight predeclared pairings: `0:0, 0:1, 1:1, 1:2, 2:0, 2:2, 3:0, 3:3`, repeated for 20 passes (160 updates).
- Final evaluation uses the four E2E-1 held-out pairings: `0:2, 1:0, 2:3, 3:1`. No held-out outcome is sent to the learner.
- Run 20 fixed seeds: 4101–4120. No parameter tuning or threshold changes after observing confirmatory outcomes.
- The learner receives only eight numeric channels, fixed action `[1,0]`, and training outcome. The evaluator alone knows identity, mapping, target rule and held-out labels.

## Controls

1. **No-adaptation:** Stage-A learner evaluated under the Stage-B mapping before receiving Stage-B feedback.
2. **Linear-only:** same training observations, restricted to the 11 base features.
3. **Shuffled-outcome:** same Stage-A/Stage-B observations with training outcomes deterministically rotated before fitting the linear control.
4. **Always-interact / always-wait:** reported as simple policy baselines; balanced held-out set makes both 50%.

## Metrics

Per seed: held-out MAE, held-out decision accuracy, no-adaptation MAE/accuracy, linear-only MAE, shuffled-outcome MAE, selected feature indices/count, update count, exact SQLite prediction recovery, SQLite bytes, elapsed time, CPU user/system time, heap delta.

Aggregate: mean accuracy and MAE across 20 seeds; per-seed table retained in machine-readable JSON output.

## Pass/fail criteria

All must hold:
- Every seed achieves 4/4 held-out decisions after Stage-B feedback.
- Every seed's no-adaptation control scores below 4/4, showing that the channel change is consequential.
- Every seed recovers all held-out predictions exactly after SQLite save and fresh-instance reload (max absolute difference = 0).
- The test runs end-to-end using the frozen CLM v0.1.1 learner without changing its implementation.
- No held-out outcome is used for training or calibration.

If any criterion fails, report failure and preserve all results. No tuning on the confirmatory seeds. Any subsequent revision requires a new protocol version and fresh seeds.

## Interpretation boundary

A pass supports adaptation to a changed channel arrangement within the supplied eight-channel, pairwise feature grammar. It does not establish arbitrary representation invention, general intelligence, language understanding, long-horizon planning, chess competence or AGI.
