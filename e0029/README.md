# E002.9 — Confidence-Weighted Local Reservations

Tests whether confidence-weighted, expiring commitments, damped local deficit estimates and neighbour acknowledgements can improve decentralized coordination without a central allocator.

## Conditions
- independent: no peer messages.
- naive: unexpired peer commitments with an undamped local scarcity response.
- confidence: confidence-decayed commitments, TTL expiry, damped deficit estimates and local acknowledgements.
- confidence_no_ack: same confidence and deficit mechanism, but without acknowledgement influence.

## Metrics
Allocation score, phase scores and demand error, within-cell specialization, population role diversity, phase role changes, message count, expired commitments and acknowledgement rate.

## Run
`npm --prefix e0029 test`
`npm --prefix e0029 start`

The default benchmark uses 25 deterministic seeds (9029–9053). Node.js 20+, no external dependencies. This is an abstract simulation, not a biologically faithful model or evidence of consciousness/general intelligence.
