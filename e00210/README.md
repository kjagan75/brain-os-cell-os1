# E002.10 — Persistence and Hysteresis-Based Coordination

Tests whether cells can avoid synchronized overreaction by requiring a shortage signal to persist, enforcing a minimum commitment period and applying a switching margin. Compares independent behaviour, immediate reaction, hysteresis with neighbour acknowledgement, and hysteresis without acknowledgement.

## Conditions
- `independent`: no peer coordination.
- `instant`: immediate response to local peer supply signals.
- `hysteresis`: persistent candidate, minimum hold, switching margin and neighbour acknowledgement.
- `hysteresis_no_ack`: same hysteresis rule without acknowledgement.

## Metrics
Allocation score and phase scores, demand error, role specialization/diversity, phase role changes, communication volume, expired commitments, acknowledged switches and total switches. The benchmark reports paired score differences using identical seeds.

## Run
`npm --prefix e00210 test`
`npm --prefix e00210 start`

25 deterministic seeds (10029–10053), 100 cells, 360 epochs. Node.js 20+, no external dependencies. Abstract simulation only; not evidence of biological equivalence, consciousness or general intelligence.
