# BRAIN-OS E2E-3 — Chess Endgame Validation Protocol

**Status:** Frozen before implementation and confirmatory execution.  
**Branch:** `brain-os-e2e-3-chess-endgame`  
**Parent:** `brain-os-e2e-2-representation-adaptation`  
**Scope:** King-and-rook versus lone king (K+R vs K), standard chess rules.

## Research question

Can the BRAIN-OS learner select legal moves, improve its move choices from outcome feedback, retain learned experience in SQLite, and reuse that experience on positions not encountered during training?

This is a constrained chess endgame experiment, not a claim of general chess strength or AGI.

## Environment / learner boundary

- A chess rules library may generate legal moves, apply moves, and report check, checkmate, stalemate, and terminal state.
- The environment may provide a transparent, deterministic opponent policy.
- The learner alone selects the BRAIN-OS side's moves.
- No Stockfish, chess engine, opening book, pretrained chess policy, or engine-generated move score may be used.
- The learner receives the current legal-action list and observable board state, plus outcome feedback after a game. It must not receive hidden evaluator labels or future moves.
- Record every selected move, legal-action set, game result, model update, and persistence/reload event.

## Frozen evaluation design

- Use K+R vs K positions only; reject positions that are illegal, already terminal, or do not have the intended material.
- Split positions by board arrangement before training. Training positions and held-out positions must be disjoint.
- Use fixed seeds and the same deterministic opponent policy for learner and baselines.
- Training feedback may use completed-game outcome only. Held-out games are evaluation-only; no held-out outcome may update the learner.
- Compare against (1) uniform random legal move selection and (2) a transparent non-learning material/king-safety heuristic. The heuristic is a baseline only and may not provide moves to the learner.
- Save the learned experience to SQLite, close the database, create a fresh learner instance, reload, and repeat held-out probes.

## Acceptance criteria

All must pass before claiming this E2E milestone:
1. 100% of learner-selected moves are legal.
2. Learner completes the predeclared training games without illegal-state or rule-engine errors.
3. On held-out positions, the trained learner improves the predeclared outcome metric over its own untrained baseline and the random-legal baseline across the fixed seed set.
4. Report the heuristic baseline independently; do not hide a failure to beat it.
5. SQLite reload reproduces every held-out action score exactly (maximum absolute difference = 0).
6. No held-out game outcome or label is used for training, calibration, or model selection.
7. Full per-seed and per-position outcomes are retained, including negative results.

Exact position FENs, seed list, game count, move cap, reward definition, and numeric improvement threshold must be committed in the implementation protocol amendment before the first confirmatory run. Development runs must use separate development seeds and positions.

## Interpretation boundary

A pass supports only the measured K+R vs K task under this environment and opponent. It does not establish full-chess competence, broad transfer, long-horizon planning beyond this task, autonomous representation invention, language understanding, or AGI.
