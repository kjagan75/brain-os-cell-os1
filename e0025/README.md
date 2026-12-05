# E002.5 — Resilience and Emergent Specialization

A reproducible, seeded experiment testing whether identical-genome cells can develop differentiated behavior, maintain collective allocation after permanent cell loss, and benefit from different communication topologies.

## Controlled experiment
- 100 cells begin with one identical immutable genome.
- Each cell senses only a subset of five resource demands and learns local demand estimates.
- Workload has three controlled phases: compute-heavy, memory-heavy, then communication-heavy.
- At epoch 160, 25% of cells are permanently removed. No replacement or central reassignment occurs.
- The remaining cells continue learning and communicating.

## Network conditions
- `none`: local sensing only.
- `ring`: fixed ring neighborhood.
- `random`: fixed random neighbors.
- `adaptive`: random neighbors with trust updated from overlapping sensor agreement.

Each condition uses independent deterministic random streams for demand, sensor assignment, network, policy, and cell removal. Thus the workload and removed-cell set are held constant across topology comparisons for a given seed.

## Metrics
- Pre-shock, immediate post-shock, and final allocation scores.
- Recovery latency: epochs elapsed before the first 5-epoch post-shock window reaches 95% of the pre-shock 20-epoch baseline. A value of 0 means the first measurable window already meets the threshold (immediate resilience); null means it was not reached.
- Role diversity: normalized entropy of the surviving cells' dominant actions.
- Specialization index: one minus mean normalized per-cell action entropy.
- Role stability: fraction of surviving cells whose dominant action is the same before and after the shock.
- Active fraction and connection trust.

These are operational proxies. Dominant actions are not proof of meaningful specialization, and a failure to meet the recovery threshold is reported rather than hidden. The demand phases also change over time, so recovery metrics measure the combined effect of cell loss and continued adaptation.

## Run
```bash
npm --prefix e0025 test
npm --prefix e0025 start
```
The default run reports one four-topology comparison and a 25-seed benchmark (5025–5049). No external dependencies; Node.js 20+.
