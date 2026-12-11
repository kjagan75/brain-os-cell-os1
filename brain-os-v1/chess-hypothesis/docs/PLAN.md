# Chess Hypothesis Delivery Plan

Status: first end-to-end task run passed  
Execution: CPU-first, local SQLite memory, no LLM or chess engine

| ID | Increment | Status | Evidence |
|---|---|---|---|
| CHESS-0.1 | Legal chess environment and hybrid feature-neuron action loop | Complete | `src/brain.mjs`; chess.js legal-move tests |
| CHESS-0.2 | Reward updates, self-play experience and SQLite persistence | Complete | 20 games / 943 plies; 552 stored experiences |
| CHESS-0.3 | Held-out tactical transfer | Complete — narrow | Untrained `Kd2`; trained `Rxh8+`; same result after reload |
| CHESS-0.4 | Multi-position benchmark and baseline statistics | Next | Not started |
| CHESS-0.5 | Defended captures, tactical traps and reward reversal | Next | Not started |
| CHESS-0.6 | Shuffled-reward and random-policy controls across seeds | Next | Not started |
| CHESS-0.7 | Expand internal representation only after controls | Future | Evidence required |

## Current acceptance evidence

- [x] Legal move selection through chess.js; no illegal moves generated.
- [x] Hybrid neuron primitives reused from EHN-1.
- [x] Reward changes persistent feature association weights.
- [x] 20 self-play games against a random legal opponent.
- [x] 80 controlled reward-learning episodes.
- [x] Held-out board layout differs from training layout.
- [x] Trained action differs from untrained baseline and selects the queen capture.
- [x] SQLite reload reproduces the trained held-out action.
- [x] Chess tests 4/4 and EHN-1 tests 8/8 pass.
- [x] End-to-end GitHub Actions validation succeeds.

## Run locally

Requires Node.js 22.13+.

```bash
cd brain-os-v1/chess-hypothesis
npm install
npm test
npm run demo
```

## Scientific boundary

This validates a narrow reward-based feature association, not chess competence or AGI. Board/action feature vocabulary and material reward are hand-specified. Do not claim autonomous representation discovery. Next, try to falsify the result with multiple unseen positions, defended captures, shuffled rewards and independent random seeds before expanding the architecture.
