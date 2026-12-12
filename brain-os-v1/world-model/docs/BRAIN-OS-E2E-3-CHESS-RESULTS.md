# BRAIN-OS E2E-3 — Confirmatory Results

**Result: SOFTWARE PASS; NARROW SCIENTIFIC CRITERION PASS.** This is not a chess-strength or AGI result.

## Execution

- Protocol: `BRAIN-OS-E2E-3-CHESS-VALIDATION-PROTOCOL.md`, frozen before this run.
- Seeds: 20261233–20261252 (20).
- Training: 16 games per seed; 320 games total; 80-ply cap; epsilon 0.30.
- Positions: four training FENs and four disjoint held-out FENs, as listed in the protocol.
- Runtime: local Linux execution, Node.js v22.16.0.
- Confirmatory benchmark elapsed locally: **32,416 ms** (Node.js v22.16.0).\n- GitHub Actions benchmark elapsed: **22,685 ms** (Node.js v24.22.3).
- Automated tests: **9 passed, 0 failed** on the local runtime.
- Interactive CLI smoke test: board displayed, BRAIN-OS made a legal opening move, legal Black replies were listed, and quit was handled cleanly.

## Aggregate measurements

| Measure | Result |
|---|---:|
| Training games | 320 |
| Learner moves / persisted experiences | 5,267 |
| White wins vs seeded random-legal Black | 29 |
| Draws | 261 |
| Black wins | 0 |
| Move-limit cutoffs | 30 |
| Mean held-out potential delta — trained learner | **0.79125** |
| Mean held-out potential delta — untrained learner | 0.33750 |
| Mean held-out potential delta — random legal | 0.219375 |
| Mean held-out potential delta — one-ply heuristic | 1.35000 |
| Legal held-out selections | 20/20 seeds |
| Exact SQLite held-out probe recovery | 20/20 seeds |
| Total runtime | 32.416 s |

The trained learner exceeded the untrained mean in 19/20 seeds and the random-legal mean in 18/20 seeds. The frozen aggregate criterion (trained mean greater than both controls) passed. It did **not** beat the simple one-ply heuristic.

## Per-seed held-out potential delta

| Seed | Trained | Untrained | Random | Heuristic |
|---:|---:|---:|---:|---:|
| 20261233 | 0.4375 | 0.3375 | 0.0000 | 1.3500 |
| 20261234 | 0.4375 | 0.3375 | 0.0000 | 1.3500 |
| 20261235 | 0.4375 | 0.3375 | 0.0000 | 1.3500 |
| 20261236 | 0.4375 | 0.3375 | 0.0000 | 1.3500 |
| 20261237 | 1.3500 | 0.3375 | 0.0000 | 1.3500 |
| 20261238 | 1.3500 | 0.3375 | 0.0000 | 1.3500 |
| 20261239 | 0.4375 | 0.3375 | 0.0000 | 1.3500 |
| 20261240 | 1.3500 | 0.3375 | 0.3375 | 1.3500 |
| 20261241 | 0.3750 | 0.3375 | 0.3375 | 1.3500 |
| 20261242 | 1.3500 | 0.3375 | 0.3375 | 1.3500 |
| 20261243 | 1.3500 | 0.3375 | 0.3375 | 1.3500 |
| 20261244 | 0.7125 | 0.3375 | 0.6750 | 1.3500 |
| 20261245 | 0.4375 | 0.3375 | 0.6750 | 1.3500 |
| 20261246 | 0.0000 | 0.3375 | 0.6750 | 1.3500 |
| 20261247 | 0.4375 | 0.3375 | 0.3375 | 1.3500 |
| 20261248 | 0.4375 | 0.3375 | 0.3375 | 1.3500 |
| 20261249 | 0.4375 | 0.3375 | 0.3375 | 1.3500 |
| 20261250 | 1.3500 | 0.3375 | 0.0000 | 1.3500 |
| 20261251 | 1.3500 | 0.3375 | 0.0000 | 1.3500 |
| 20261252 | 1.3500 | 0.3375 | 0.0000 | 1.3500 |

## Interpretation and limitations

1. The learner updates a small linear action-value model over a hand-designed eight-feature vocabulary. The reward is a hand-designed potential change. This is not autonomous representation discovery.
2. The primary metric is **one-move shaped potential delta**, not checkmate rate, game score on held-out positions, mate distance, or generalisation to arbitrary chess positions.
3. The heuristic baseline scores 1.35 on every held-out position and exceeds the trained learner's 0.79125 mean. The learner has not learned a stronger strategy than the supplied heuristic.
4. The specialized rules implementation covers only K+R vs K; it is not a general chess rules library. It does not implement other pieces, castling, promotion, en passant, or repetition draws.
5. The 29 training wins and 261 draws are against a seeded random-legal king opponent. They should not be interpreted as chess competence.

## Validation status

- Local Node.js tests: 9/9 passed.
- Local benchmark: all legal-move and exact-restart criteria passed; aggregate shaped-progress criterion passed.
- GitHub Actions run [49000476729](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/49000476729) — **success**. Nine tests passed, the 20-seed benchmark passed its software and aggregate scientific criteria, and the 18.8 KB benchmark JSON artifact was retained.
- No merge to `main`; no changes to E2E-1, E2E-2, or earlier chess experiment branches.
