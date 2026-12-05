# BRAIN-OS / CELL-OS

Four reproducible Node.js experiments studying adaptive collective behaviour.

- **E001 — Baseline:** 100 identical agents, no learning or communication.
- **E002 — Adaptive collective:** initial learning and communication prototype; retained for comparison.\n- **E002.1 — Contextual learning:** removes action-selection tie bias, adds context-specific learning, reward-weighted neighbour messages and a multi-seed benchmark.\n- **E002.2 — Demand-responsive collective:** uses public scarcity feedback to reward under-supplied actions and penalise over-supplied actions. It measures allocation error, phase adaptation, energy, survival and emergent behavioural profiles. No predefined roles; genetic evolution disabled.

These are computational abstractions inspired by biology, not biologically faithful simulations or claims of consciousness.

## Requirements
Node.js 20+. No external dependencies.

## Run in Codespaces
```bash
npm test
npm run e001
npm run e002\nnpm --prefix e0021 start\nnpm run e0022
```

E002 runs full learning+communication, a no-learning/no-communication control, and learning with communication signals disabled. Results are JSON. Compare multiple seeds; improvement and specialisation are hypotheses to measure, not guaranteed outcomes.