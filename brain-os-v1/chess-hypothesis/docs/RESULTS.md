# BRAIN-OS Chess Hypothesis — Results

Validated code commit: `227e3376c17d980936301ef2f4a3d0e2b6c60c75` (final PR head also revalidated after documentation updates)  
Environment: GitHub Actions, Ubuntu runner, Node.js 24.22.3, chess.js 1.4.x, SQLite via Node built-in.

## End-to-end sample

| Measurement | Result |
|---|---:|
| Untrained held-out action | `Kd2` (`e1d2`), score 0 |
| Self-play games vs random legal opponent | 20 |
| Self-play plies | 943 |
| Controlled reward-learning episodes | 80 |
| Distinct learned features | 26 |
| Stored experiences | 552 |
| Trained held-out action | `Rxh8+` (`h1h8`) |
| Trained held-out score | 23.72 |
| Same action after SQLite reload | `Rxh8+` (`h1h8`) |
| Held-out capture selected | Yes |
| Persistence matched | Yes |
| Demo acceptance | Pass |

The held-out position moves the rook and queen to different squares from the training position. The untrained and trained probes use the exact same held-out FEN. The learned policy selected the queen capture after experience; a fresh brain loaded from SQLite selected the same move.

## Automated validation

- Chess tests: 4 passed, 0 failed.
- EHN-1 tests: 8 passed, 0 failed.
- EHN-1 causal association demo: pass.
- Chess end-to-end demo: pass.
- Final PR-head combined workflow: [run 48855034159](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48855034159) — success.
- Final push validation: [run 48855022323](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48855022323) — success.

## Interpretation

This supports a narrow claim: reward-updated feature associations can change move selection on a different board layout and survive persistence. The task representation, legal-move generator, feature vocabulary, and material-based reward are supplied by the implementation. This does not yet demonstrate autonomous representation formation, strategic chess competence, long-horizon planning, or AGI.

## Immediate next falsification tests

1. Repeat across a suite of unseen positions, not one held-out example.
2. Include defended captures and tactical traps; verify the learner can suppress a previously useful capture preference.
3. Compare trained, untrained, random, and shuffled-reward controls over identical seeds.
4. Measure performance over learning curves and independent random seeds.
