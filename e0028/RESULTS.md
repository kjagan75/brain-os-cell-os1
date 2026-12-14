# E002.8 — Decentralized Capacity Negotiation Results

**CI run:** [47570376785](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47570376785)  
**Benchmark:** 25 deterministic seeds (8028–8052), 100 cells, 360 epochs, three changing demand phases.

## Results

| Condition | Mean allocation score | Within-cell specialization | Population role diversity | Combined specialization quality |
|---|---:|---:|---:|---:|
| Independent | 0.9050 | 0.0392 | 0.7814 | 0.0306 |
| Observation broadcast | 0.8401 | 0.0567 | 0.5818 | 0.0329 |
| Capacity + commitment negotiation | 0.8048 | 0.0748 | 0.4986 | 0.0373 |
| Capacity without current commitments | 0.6406 | 0.1319 | 0.5345 | 0.0705 |

## Interpretation

- The independent condition achieved the strongest allocation score (0.9050). In this setup, local sensing and independent decisions were already effective.
- Observation broadcast reduced allocation score to 0.8401. Sharing local demand observations did not improve the collective result.
- Capacity and commitment negotiation scored 0.8048. It increased within-cell specialization slightly, but reduced population role diversity and overall allocation quality.
- Removing current commitments and using capacity profiles alone performed worst (0.6406). Capacity advertisements without reliable information about what peers are actually doing were insufficient and encouraged poor allocation.
- Negotiation conditions increased individual action consistency, but this did not translate into better collective specialization or task performance.
- Therefore, this experiment does **not** show that decentralized capacity negotiation improves this model. It exposes a coordination failure: local scarcity estimates can cause cells to overreact to the same apparent shortage.

## Research conclusion

Do not adopt the current negotiation rule as the CELL-OS coordination mechanism. E002.9 should test a more conservative protocol: advertise capacity and commitment with a confidence/expiry value, use damped deficit updates rather than a full normalized scarcity bonus, and add a local reservation or acknowledgement step to reduce synchronized over-allocation. Compare against the independent baseline using identical demand trajectories and seeds.

## Limits

The neighbourhood is a fixed ring and capacity is a synthetic per-cell capability vector. The demand evaluator is external and does not provide global reward to cells. This is an abstract agent-based simulation, not a biologically faithful model and not evidence of consciousness or general intelligence.
