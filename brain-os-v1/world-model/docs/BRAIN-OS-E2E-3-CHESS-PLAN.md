# BRAIN-OS E2E-3 — Chess Endgame

## Objective
Build a small, measurable chess end-to-end task that tests legal move selection, feedback learning, generalisation to unseen board arrangements, and durable SQLite memory on a normal CPU machine.

## Isolation
- New branch: `brain-os-e2e-3-chess-endgame`.
- Parent: `brain-os-e2e-2-representation-adaptation`.
- E2E-1 Key/Lock, E2E-2 Representation Adaptation, and earlier chess PRs remain unchanged.
- No merge to `main` or any baseline branch without explicit approval.

## Sequence
1. Freeze the chess task boundary and acceptance protocol. (Started)
2. Inspect and reuse only rule/environment components from the earlier chess work; do not import EHN-1 decision logic as an assumed improvement.
3. Implement a minimal learner that owns move selection, plus random-legal and transparent heuristic controls.
4. Add legal-move, feedback-update, held-out-position, and SQLite restart tests.
5. Run development-only smoke tests; amend/freeze exact confirmatory positions, seeds, and thresholds before confirmatory execution.
6. Run the complete experiment and retain raw per-seed results.
7. Report scientific acceptance separately from software/CI success.

## Current status
- Branch created from the E2E-2 branch.
- Initial protocol and status documents added.
- No chess implementation or confirmatory run is claimed yet.
