# E002.7 — Self-Organising Specialisation Results

**CI run:** [47569795965](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/47569795965)  
**Benchmark:** 25 deterministic seeds (7027–7051), 100 cells, 360 epochs, three changing demand phases. The reported results use the tuned configuration (exploration 0.01, role inertia 0.22, softmax temperature 10).

## Results

| Condition | Mean allocation score | Within-cell specialization | Population role diversity | Combined specialization quality |
|---|---:|---:|---:|---:|
| Independent | 0.8405 | 0.1487 | 0.7353 | 0.1092 |
| Observation sharing | 0.4907 | 0.2133 | 0.5872 | 0.1252 |
| Local niche pressure | 0.7988 | 0.0908 | 0.5474 | 0.0497 |
| Niche pressure, no inertia | 0.8451 | 0.0514 | 0.3873 | 0.0199 |

## Interpretation

- Observation sharing increased individual role consistency, but allocation performance collapsed to 0.491. Neighbour role agreement rose to 0.748, indicating strong local synchronization: cells copied a similar response instead of distributing work in line with demand.
- Local crowding pressure recovered much of the allocation score (0.799), but did not produce strong specialization.
- Removing role inertia improved allocation to 0.845, slightly above the independent baseline (0.841), but reduced role consistency and population role diversity.
- The highest combined specialization-quality value (0.1252) occurred in the sharing condition, but that condition had the worst allocation score. The metric must therefore not be treated as a standalone success measure.
- The experiment does **not** yet demonstrate robust emergent specialist groups. It demonstrates a real coordination trade-off: peer information can create synchronization, while local crowding can counter some of it at a performance cost.

## Next research question

E002.8 should test decentralized coordination protocols that share *capacity and unmet demand* rather than raw observations or peer actions. The goal is to prevent synchronization while allowing cells to form complementary roles. It should also measure specialization and task performance jointly, with explicit acceptance thresholds.

## Limits

This is a simplified agent-based simulation. Role labels are action choices, the network is a fixed ring, and the reward model is an abstraction. These results do not establish biological equivalence, consciousness or general intelligence.
