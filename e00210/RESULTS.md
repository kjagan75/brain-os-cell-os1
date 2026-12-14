# E002.10 — Persistence and Hysteresis Results

**Successful full-project CI:** [47571706995](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47571706995)  
**Benchmark:** 25 deterministic seeds (10029–10053), 100 cells, 360 epochs, three demand phases. All nine E002.10 tests passed; the complete repository workflow passed.

## Results

| Condition | Mean allocation score | Paired delta vs independent | Paired-delta SD | Mean switches |
|---|---:|---:|---:|---:|
| Independent | **0.78641** | 0.00000 | 0.00000 | 2,646 |
| Immediate peer response | 0.39087 | -0.39554 | 0.01541 | 1,813 |
| Hysteresis + acknowledgement | 0.37614 | -0.41027 | 0.01467 | 278 |
| Hysteresis, no acknowledgement | 0.37364 | -0.41277 | 0.01533 | 278 |

## Interpretation

- Independent local learning was clearly best in this experiment (0.7864).
- Immediate peer-supply response performed poorly (0.3909), consistent with the earlier finding that unmoderated neighbour signals can synchronize or destabilize decisions.
- Hysteresis reduced switching substantially, but it did not improve allocation. Cells became too reluctant to change their initial action, and performance fell further to 0.3761.
- Removing acknowledgements made little difference (0.3736). The current acknowledgement gate is therefore not demonstrated to be the dominant failure mechanism.
- Paired differences were consistently negative across the 25-seed benchmark; the paired-delta standard deviations are small compared with the approximately -0.4 mean gap. This is strong evidence that these tested coordination rules are unsuitable under this environment, not evidence that all decentralized coordination is impossible.
- The model currently refreshes each cell's commitment each epoch, so the TTL/expiry mechanism is not a meaningful source of variation in this experiment. Expiry is retained as a safety rule, but should not be interpreted as a tested driver of the result.

## Decision

Do not adopt the E002.10 peer-pressure or hysteresis rules as CELL-OS defaults. Keep independent local learning as the benchmark baseline. A future experiment should isolate a genuinely local persistence filter from peer supply, and introduce communication only as a small optional correction with explicit bounds.

## Limits

This is an abstract agent-based resource-allocation simulation with synthetic demand and a fixed ring neighbourhood. It does not model molecular genetics or establish biological equivalence, consciousness or general intelligence.
