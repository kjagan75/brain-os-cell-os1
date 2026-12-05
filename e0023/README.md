# E002.3 — Local sensing, private memory and adaptive peer communication

E002.3 extends E002.2 without changing earlier experiments. It asks whether a population of identical-genome cells can coordinate when each cell sees only a small local slice of the environment and retains its own experience.

## Model
- 100 cells with one shared immutable genome hash; genetic evolution is disabled.
- Each cell receives two noisy local sensors selected at initialisation. Sensor assignments are regulatory/environmental differences, not genome mutations.
- Each cell owns a bounded 24-entry episodic memory and a context/action value table.
- Cells choose actions from local observations, their own learned values and (in the social condition) reward-weighted messages from network neighbours.
- Peer trust changes gradually from observed peer reward. Communication is advisory, not a shared command.
- Energy, action distribution, demand mismatch, survival, memory occupancy, sensor coverage and behavioural profiles are measured.

## Conditions
1. Random control: no learning and no communication.
2. Local learning: local observations and private memory, no peer messages.
3. Local learning + communication: same model with adaptive peer messages.

All conditions use the same deterministic three-phase demand schedule per seed. Population-level allocation is measured by the evaluator; it is not fed back as a global reward to individual cells.

## Run (Node.js 20+)
```bash
npm --prefix e0023 test
npm --prefix e0023 start
```

The start command prints a single-seed three-condition comparison and a 25-seed benchmark. Results are JSON. Compare the multi-seed means and standard deviations; do not infer useful specialisation from profile count alone.

## Limitations
This is a deliberately small computational abstraction, not a biological cell model. A cell's local context is inferred from its strongest sensed feature; cells do not receive the full demand vector. Sensor assignments differ while genomes remain identical. The current reward is local demand fit plus an energy and repetition term; the benchmark determines whether this local objective produces useful collective allocation. No performance improvement or emergent intelligence is assumed.
