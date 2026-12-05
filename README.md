# BRAIN-OS / CELL-OS

Six reproducible Node.js experiments studying adaptive collective behaviour.

- **E001 — Baseline:** 100 identical agents, no learning or communication.
- **E002 — Adaptive collective:** initial learning and communication prototype; retained for comparison.
- **E002.1 — Contextual learning:** context-specific learning and reward-weighted neighbour messages.
- **E002.2 — Demand-responsive collective:** public scarcity feedback rewards under-supplied actions.
- **E002.3 — Local adaptive collective:** partial local sensing, private episodic memory, local reinforcement and adaptive reward-weighted peer communication.
- **E002.4 — Emergent specialisation and resilience:** unpredictable demand, energy constraints, temporary cell failures, recovery and four communication conditions.

These are computational abstractions inspired by biology, not biologically faithful simulations or claims of consciousness. Genetic evolution remains disabled in all experiments.

## Requirements
Node.js 20+. No external dependencies.

## Run in Codespaces
```bash
npm test
npm run e001
npm run e002
npm run e0022
npm run e0023
npm run e0024
```

E002.3 and E002.4 have independent test suites and 25-seed benchmarks. E002.4 compares random control, local learning, fixed-neighbour communication and adaptive-trust communication under changing demand and energy failures. Outcomes are hypotheses to measure, not guaranteed improvements.
