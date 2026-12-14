# E002.7 — Self-Organising Specialisation

Tests whether cells with partial local sensing can develop different useful roles and reorganise when demand changes, without a central role allocator.

## Model
- 100 cells, five resource/action types and three 120-epoch demand phases.
- Each cell senses only two of the five demand signals.
- Cells exchange partial observations with neighbours in a ring topology.
- Cells select actions from local estimates, learned reward values, local neighbour role density and (where enabled) role inertia.
- The evaluator measures collective allocation against the environment's demand; the global score is not provided to cells as a reward.
- No genome mutation, central assignment or external LLM.

## Conditions
- `independent`: no neighbour observation sharing or local niche penalty.
- `sharing`: neighbour observations, no local niche penalty.
- `niche`: neighbour observations and local crowding penalty, with role inertia.
- `niche_no_inertia`: same local niche pressure without role inertia.

## Metrics
Allocation score, phase scores, within-cell specialization, population role diversity, combined specialization quality, phase reassignment rate and neighbour role agreement. The combined measure rewards both individual role consistency and diversity across the population, avoiding the false conclusion that a population is specialized merely because every cell does the same thing.

## Run
```bash
npm --prefix e0027 test
npm --prefix e0027 start
```

Default execution includes a single-seed comparison and a 25-seed benchmark (7027–7051). Node.js 20+, no external dependencies.

This is an abstract agent-based experiment, not evidence of biological equivalence, consciousness or general intelligence.
