# E002.8 — Decentralized Capacity Negotiation

Tests whether cells can coordinate by advertising available capacity and current commitments, then estimating unmet demand from their local neighbourhood.

## Model
- 100 cells, five resource/action types and three changing demand phases.
- Each cell senses only two demand dimensions and maintains local estimates and reward values.
- Each cell advertises its current action commitment and capacity profile to nearby peers.
- Cells estimate local supply from neighbour commitments and independently choose the resource with the strongest estimated unmet demand.
- No global score is fed back as a reward; no central allocator assigns roles.

## Conditions
- independent: no peer messages.
- broadcast: peers share sensed demand observations, without capacity-based negotiation.
- negotiation: peer capacity and commitments inform local scarcity estimates.
- negotiation_no_commitment: negotiation uses demand estimates and capacity signals without commitment pressure.

## Metrics
Allocation score, phase scores and demand error, within-cell specialization, population role diversity, combined specialization quality, role change across phases, supply balance and communication volume.

## Run
```bash
npm --prefix e0028 test
npm --prefix e0028 start
```

The default run includes 25 seeds (8028–8052). Node.js 20+, no external dependencies.

This is an abstract agent-based experiment, not evidence of biological equivalence, consciousness or general intelligence.
