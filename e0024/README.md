# E002.4 — Emergent Specialisation and Resilience

A deterministic, seeded experiment testing whether identical-genome cells can coordinate under partial sensing, adapt to persistent demand changes, and recover from energy failures.

## Corrected design (v2)
- Demand changes are persistent across irregular windows rather than independently resampled noise.
- Each cell senses only a subset of five resource demands and retains bounded episodic observations.
- Cells learn demand estimates for the resources they can sense.
- Communication carries partial sensor observations, not merely peers' chosen actions.
- Adaptive communication adjusts edge trust using agreement between overlapping sensor readings.
- Energy maintenance is an independent background budget; it is no longer conflated with the fifth resource/action.
- Failure and recovery remain configurable and are measured separately. `survivalRate` now means the fraction active at the end.

## Conditions
- `random`: random action control.
- `none`: local sensing and memory without peer messages.
- `fixed`: local sensing plus equally weighted peer observations.
- `adaptive`: local sensing plus peer observations weighted by learned trust.

## Run
```bash
npm --prefix e0024 test
npm --prefix e0024 start
```

The default run reports a single-seed comparison and a 25-seed benchmark (4001–4025). Metrics include allocation score, energy, active rate, failure/recovery events, dominant roles, messages, and connection trust.

This is a simplified computational model, not a biological simulation or evidence of consciousness. A benchmark improvement is only evidence for this model under its tested assumptions.
