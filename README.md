# BRAIN-OS / CELL-OS

Two reproducible Node.js experiments studying adaptive collective behaviour.

- **E001 — Baseline:** 100 identical agents, no learning or communication.
- **E002 — Adaptive collective:** 100 initially identical cells with local observations, reinforcement learning, neighbour signalling and Hebbian adaptive connections. No predefined roles; genetic evolution disabled.

These are computational abstractions inspired by biology, not biologically faithful simulations or claims of consciousness.

## Requirements
Node.js 20+. No external dependencies.

## Run in Codespaces
```bash
npm test
npm run e001
npm run e002
```

E002 runs full learning+communication, a no-learning/no-communication control, and learning with communication signals disabled. Results are JSON. Compare multiple seeds; improvement and specialisation are hypotheses to measure, not guaranteed outcomes.