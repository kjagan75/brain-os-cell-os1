# E002.6 — Dynamic Cell Population

A seeded Node.js experiment testing whether a collective can maintain useful behavior while its membership changes, without a central controller assigning roles.

## Model
- Starts with 80 cells; maximum population is 100.
- Every cell has the same immutable genome hash, a unique identity, partial sensors, local demand estimates, energy and reward history.
- Cells exchange observations with nearby living peers through a dynamically rebuilt ring neighborhood.
- At epoch 90, 20% of living cells temporarily fail for 12 epochs, then recover.
- At epoch 130, 10 new founder cells join (when the selected condition permits joining).
- At epoch 190, 10% of living cells permanently leave (when departures are enabled).
- From epochs 210–290, individual cells may reproduce when their own age, energy and reward history meet thresholds. Offspring inherit the parent's sensor coverage and learned estimates. The genome is not mutated.
- Population capacity is a hard safety bound; no central process assigns cell roles or chooses parents.

## Ablation conditions
- \`full\`: failure/recovery, joining, leaving and reproduction.
- \`no_reproduction\`: joining, leaving and failure/recovery, but no births.
- \`no_join\`: reproduction, leaving and failure/recovery, but no external entrants.
- \`fixed\`: failure/recovery only; no joining, leaving or reproduction.

## Measurements
Allocation score, final and peak population, active population, joins, departures, births, failures, recoveries, energy, reward and behavioral role diversity. These are operational model metrics, not evidence of consciousness or biological equivalence. Genetic evolution is disabled.

## Run
\`\`\`bash
npm --prefix e0026 test
npm --prefix e0026 start
\`\`\`

The default run reports a single-seed comparison and a 25-seed benchmark (6026–6050). No external dependencies; Node.js 20+.
