# E002.4 — Emergent Specialisation and Resilience

A deterministic, seeded experiment testing whether a population of identical-genome cells can develop differentiated roles, coordinate under partial sensing, and recover from energy failures while demand changes unpredictably.

## Conditions
- `random`: random action control.
- `none`: local learning without peer messages.
- `fixed`: local learning with equally weighted neighbour messages.
- `adaptive`: local learning with neighbour trust updated from peer reward.

## Model
- 100 identical-genome cells; genetic evolution remains disabled.
- Each cell senses only a subset of five resource/action demands.
- Demand is resampled at irregular windows from a seeded random process.
- Cells maintain bounded private episodic memory and local action values.
- Energy decreases with activity; maintenance restores energy.
- Cells crossing the failure threshold become temporarily inactive and can recover.
- Neighbour communication is advisory; adaptive mode learns edge trust.

## Run
```bash
npm --prefix e0024 test
npm --prefix e0024 start
```

The default run reports a single-seed comparison and a 25-seed benchmark (4001–4025). Metrics include allocation score, energy, minimum active rate, failure/recovery events and dominant-role distribution.

This is a simplified computational model, not a biological simulation or evidence of consciousness. Results are hypotheses to test; a high score alone does not establish robust intelligence.
