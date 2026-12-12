# BRAIN-OS E2E-3 — K+R vs K Validation Protocol

**Status:** Confirmatory protocol frozen before the confirmatory seed run below.  
**Branch:** `brain-os-e2e-3-chess-endgame`  
**Parent:** `brain-os-e2e-2-representation-adaptation`

## Research question and boundary

Can the BRAIN-OS learner select legal moves, improve one-move endgame progress from reward feedback, and retain its learned action scores in SQLite on held-out K+R vs K positions?

This is a constrained endgame task. The in-repository rules engine implements only kings and one white rook: legal king/rook movement, check, checkmate, stalemate, rook capture and a 50-move limit. It is not a full chess implementation. No Stockfish, chess.js, opening book, pretrained policy, or engine-generated move score is used.

The learner selects White moves. A seeded random-legal policy controls Black during training. In the interactive mode, the human controls Black and each response provides feedback to the learner.

## Frozen positions

Training positions (four):
1. `7k/8/8/8/8/8/8/R3K3 w - - 0 1`
2. `8/7k/8/8/8/8/8/R3K3 w - - 0 1`
3. `8/8/7k/8/8/8/8/R3K3 w - - 0 1`
4. `8/8/8/7k/8/8/8/R3K3 w - - 0 1`

Held-out positions (four; never trained or updated on):
1. `6k1/8/8/8/8/8/8/1R1K4 w - - 0 1`
2. `8/8/7k/8/8/8/8/2R1K3 w - - 0 1`
3. `8/8/8/6k1/8/8/8/R2K4 w - - 0 1`
4. `8/8/8/8/8/5k2/8/R3K3 w - - 0 1`

## Confirmatory run configuration

- Seeds: **20261233–20261252** (20 independent deterministic seeds).
- Training: 16 games per seed; 80-ply cap; epsilon 0.30; fixed LCG seeded by the run seed.
- Learner reward: twice the change in the supplied board-potential function, clipped to [-2, 2], with terminal checkmate reward applied by the training loop.
- The board-potential function is explicitly hand-designed from black-king edge distance, white-king support distance, rook alignment and check. It is a shaped progress proxy, not a checkmate-distance oracle.
- Held-out evaluation: choose one legal move on each of the four held-out FENs and measure immediate change in that same potential function. No held-out outcome is fed back.
- Persistence: close each seed's SQLite database, construct a fresh learner, reload and compare all four held-out probes exactly.
- Baselines: untrained zero-weight learner, seeded random legal move, and a one-ply heuristic that directly maximizes the supplied potential. The heuristic is reported independently and is not used by the learner.

## Acceptance criteria

All software criteria must pass:
1. Every selected held-out move is legal.
2. All 20 SQLite reloads reproduce all four held-out probes exactly.
3. All training games complete without illegal moves or rules-engine exceptions.
4. Held-out positions remain evaluation-only.

Scientific criterion:
- Mean trained held-out potential delta across the 20 seeds must exceed both the untrained learner and random-legal baseline.
- Report the heuristic comparison even if the learner does not beat it.

A scientific failure does not invalidate software correctness. Do not tune against these confirmatory seeds; any algorithm change requires a new protocol and fresh seeds.

## Interpretation boundary

Even a pass supports only improved one-move shaped progress on these eight fixed K+R vs K arrangements. It does not establish a forced-mate strategy, robust chess competence, arbitrary representation learning, broad transfer, or AGI.
