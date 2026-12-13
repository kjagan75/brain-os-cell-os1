# Sprint 1.1.5 — Held-out layout diversity and generalisation audit

## Why this sprint exists
The Sprint 1.1.4 benchmark reports 20 seeds, but the prior generator derived all three row coordinates from seed modulo 5. Consequently, the 20 benchmark seeds represented only five distinct coordinate layouts repeated four times. The benchmark's sample count overstated layout diversity. The prior results remain valid for those five configurations but must not be described as 20 independent layouts.

## Objective
Correct the environment generator and benchmark so every held-out seed in the evaluation set maps to a distinct layout. Preserve Sprint 1.1.4 as historical evidence; do not rewrite its result or claim it demonstrated broad transfer.

## Changes
- Expand the Key-Lock grid from 5×5 to 5×7.
- Derive start, key and mandatory-door rows from independently salted deterministic 32-bit seed mixing, rather than seed modulo grid height.
- Keep the vertical barrier and mandatory locked door invariant so the task remains solvable and comparable.
- Assert 20 distinct layout signatures for held-out seeds 300–319 and 10 distinct layouts for baseline seeds 200–209.
- Retain the equal 100-action budget, learned/shortest-path/random policies, SQLite restart evaluation and JSON evidence artifact.
- Preserve layout-scoped maps and transition memory; no cross-layout memory leakage is allowed.

## Required evaluation
1. Prove unique layout signatures before running the benchmark.
2. Solve all 20 held-out layouts with the learned policy and cross each mandatory door.
3. Solve all 20 with the conventional shortest-path/frontier baseline.
4. Measure random exploration under the same action budget.
5. Train, close SQLite, reopen it and confirm the model drives decisions on the same trained layout.
6. Report per-seed outcomes, mean/maximum actions, success rates and model-driven decisions after restart.
7. Re-run the shared-core and Sprint 1 regressions without changing the estimator or memory-policy conclusions.

## Acceptance and interpretation
- Exactly 20 distinct held-out layout signatures; no repeated layout counted as an independent seed.
- Learned and conventional policies solve all held-out layouts within 100 actions.
- Restart restores supported predictions and produces model-driven decisions.
- Benchmark report is retained by CI.
- Any superiority claim must be supported by paired per-layout outcomes and uncertainty intervals. A lower mean alone is descriptive, not sufficient evidence.
- This remains a deterministic synthetic grid experiment. It does not establish open-world learning, cross-domain transfer, causal reasoning or AGI.

## Non-goals
- Do not alter the Sprint 1 multi-sensor estimator, uncertainty calibration, memory utility gate or E1.2 evidence.
- Do not merge PR #138 or #139.
- Do not treat repeated-task restart reuse as cross-layout transfer.
