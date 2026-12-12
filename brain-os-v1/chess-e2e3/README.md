# BRAIN-OS E2E-3 — Playable K+R vs K

A small CPU-first chess endgame experiment. White is BRAIN-OS (a learned action-value policy); Black is a human in interactive mode or a seeded random-legal opponent during training. No chess engine or pretrained move policy is used.

## Run locally

Requires Node.js >=22.13 (uses built-in `node:sqlite`).

```bash
cd brain-os-v1/chess-e2e3
npm test
npm run benchmark
npm run play
```

Interactive mode: you control the black king. Enter moves as `h8-h7`; the game prints legal replies. The SQLite learner memory is saved to `brain-os-krk-memory.sqlite` by default. You can provide an alternate starting FEN and DB path:

```bash
npm run play -- '7k/8/8/8/8/8/8/R3K3 w - - 0 1' ./my-chess-memory.sqlite
```

The rules engine is deliberately restricted to K+R vs K. The learner uses an eight-feature hand-designed representation and shaped reward. See the validation protocol and results for exact scope and measured limitations.
