# E002.6 — Benchmark results

**CI run:** [47569174699](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47569174699)  
**Benchmark:** 25 deterministic seeds (6026–6050), 80 initial cells, capacity 100, 320 epochs.

## Results

| Condition | Mean allocation score | Mean final population | Mean births | Joins | Departures | Failures / recoveries |
|---|---:|---:|---:|---:|---:|---:|
| Full dynamic | 0.88314 | 100 | 19 | 10 | 9 | 16 / 16 |
| No reproduction | 0.88327 | 81 | 0 | 10 | 9 | 16 / 16 |
| No joining | 0.88193 | 100 | 28 | 0 | 8 | 16 / 16 |
| Fixed population | 0.88341 | 80 | 0 | 0 | 0 | 16 / 16 |

## Interpretation

- The full dynamic condition reached the 100-cell capacity after 10 new entrants, 9 permanent departures and an average of 19 births.
- The no-reproduction condition ended at 81 cells, exactly reflecting joining minus departures; this confirms that reproduction, rather than a hidden population reset, replenished the full condition.
- All 16 temporarily failed cells recovered on average in every seed.
- Allocation scores are nearly identical across conditions (about 0.882–0.883). This experiment demonstrates population turnover and replenishment, not a measurable allocation-performance advantage from reproduction or joining.
- The no-joining condition reached capacity through reproduction alone (28 births on average).
- Role diversity was lower in the full dynamic condition than the fixed control. Inherited sensor coverage and learned estimates may reinforce existing behavior; future experiments should test whether offspring should inherit all learned state or only a subset.

## Limits

This is a simplified agent-based model. A shared genome hash does not model molecular genetics; reproduction copies selected internal state and does not mutate genes. Local ring-neighbor communication is an abstraction. These results do not establish biological equivalence, consciousness, or general intelligence.
