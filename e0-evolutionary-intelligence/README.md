# BRAIN-OS E0 — Evolutionary Intelligence Foundation

An independent-from-scratch Python research prototype. This project lives in its own directory and branch; it does not import, call, or reuse existing BRAIN-OS/NLCI implementation code.

## Current implemented scope
- Bounded internal state and transparent intrinsic-drive scoring.
- Autonomous discovery of missing concepts from a synthetic environment's concept inventory.
- Goal generation without the caller supplying a goal list.
- Learning facts from environment feedback and retaining their evidence source/confidence.
- Append-only experience, fact, and prediction-trial records in SQLite.
- Durable internal state, learned knowledge, and prediction evidence across process restarts.
- A bounded autonomous cycle that stops when its known inventory is learned or its step budget is exhausted.
- Pre-action success forecasts for the current synthetic fact-lookup task, updated from prior observed outcomes using a Beta(1,1) prior.
- Task-conditioned metacognitive status with Brier score, aggregate calibration gap, posterior mean, and Wilson interval.
- A chronological, leakage-safe held-out comparison of task-conditioned Beta estimates against a pooled Beta baseline, including per-context Brier scores.
- A controlled three-family synthetic benchmark with explicit difficulty, separate training and held-out outcomes, and repeated trials.
- A fixed-forecast held-out evaluator that derives all forecasts exclusively from training outcomes; changing held-out labels cannot change the forecasts.
- A three-estimator comparison: task-conditioned Beta, pooled Beta, and a fixed-strength partial-pooling/shrinkage baseline.
- Repeated synthetic evaluation across 12 independent seeds in nominal and shifted regimes, retaining per-seed metrics without automatic strategy promotion.
- CLI output containing the three-family benchmark report, including sample counts, per-family forecasts and Brier scores.\n- A separate, auditable two-edge relational-composition primitive that derives a relation from two matching stored facts and preserves premise evidence identifiers; it is not yet connected to the live agent.

The live autonomous fact-learning loop is still limited to one synthetic fact-lookup task family. The three-family benchmark is a controlled offline evaluation, not a live general-purpose agent learning across those families. It does not yet generalise to unseen task families or change strategy selection. This remains a small closed-world demonstration, not open-ended curiosity, general reasoning, or an AGI claim.

## Requirements
- Python 3.12+
- No third-party runtime dependencies in the initial kernel
- SQLite (Python standard library)
- pytest for development tests

## Run
```bash
python -m pip install -e ".[dev]"
python -m e0_foundation --db e0_memory.sqlite3 --steps 10
pytest
```

The same database can be reused across runs. The demo does not require an LLM, network access, credentials, or a training dataset.

## Evidence policy
A feature is considered implemented only when:
- its behaviour is specified;
- tests cover normal and failure cases;
- the full suite passes;
- the demo emits inspectable evidence;
- claims remain within what the tests demonstrate.

## Safety boundary
The prototype may propose learning goals and candidate strategy changes. It cannot alter its protected objective, execute arbitrary shell commands, access external accounts, spend money, or deploy self-modifying code. Candidate changes require tests and explicit promotion gates.


## Controlled task-selection experiment

The CLI also runs a synthetic curriculum experiment comparing three task-selection policies: uniform random selection, round-robin selection, and a short-window learning-progress heuristic with an exploration bonus. Each policy receives the same family definitions and training budget. It is evaluated on 24 deterministic seeds; after training, the selection policy is frozen and each task family receives separate held-out trials. The report includes per-seed outcomes, selection counts, per-family held-out results, and paired-seed bootstrap intervals against both controls.

This is an experiment harness only: the simulator's success probability rises with practice according to stipulated synthetic learning curves. It does not update the E0 agent's real skill model, demonstrate transfer to unseen tasks, or establish that adaptive selection is better. No policy is promoted.

## Task-selection robustness matrix

The CLI now adds a predeclared six-scenario stress matrix for the three task-selection controls. Scenarios vary the learning-curve shape (balanced, early saturation, late bloomers), noisy training feedback, and upward/downward shifts between training and held-out success probabilities. Each policy receives the same budget; the report retains per-seed outcomes and paired-seed bootstrap intervals against random and round-robin controls.

The stress matrix is synthetic and diagnostic. No policy is promoted from these results. In particular, the shifted evaluation changes held-out success probabilities but does not model arbitrary semantic or compositional transfer to unseen tasks.


The stress matrix also compares an experimental Bayesian-smoothed progress candidate. It estimates progress as the difference between Beta(1,1)-smoothed recent and preceding outcome windows, with an uncertainty bonus. This is a candidate for comparison only; it is not connected to the live agent and will be judged against the same random and round-robin controls.


The robustness matrix now includes a Beta-Bernoulli expected-information-gain policy. For each task, it estimates the mutual information between the unknown task success probability and one additional binary observation, then selects the task with the greatest expected information gain. This is an uncertainty-reduction policy, not a learning-progress predictor. It remains experimental and must beat fixed controls across held-out scenarios before any live integration is considered.


## Utility- and cost-aware exploration

The next experiment adds a utility-weighted expected-information-gain candidate. Each task declares a positive utility weight and action cost; the selector ranks expected information gain multiplied by utility and divided by action cost. The benchmark adds a value/cost trade-off scenario and reports both raw held-out success and utility per training cost. This remains a synthetic decision-theory experiment, not a live drive system.


## Relational reasoning primitive (experimental)

A separate module, `e0_foundation.reasoning`, implements a bounded symbolic composition:
`A --r--> B` plus `B --r--> C` can derive `A --r2--> C`. The caller supplies both relation names and the composition rule. Each derived fact retains the two premise evidence identifiers. The derived confidence is the minimum premise confidence, a conservative bottleneck heuristic rather than a calibrated probability.

This primitive is deliberately not wired into the autonomous agent or SQLite fact store yet. It demonstrates a tested inference operation and a minimal structural-transfer check across renamed entity labels; it does not learn rules, understand relation semantics, resolve contradictions, or establish general reasoning. See `docs/RELATIONAL_REASONING_PRIMITIVE_2026-12-17.md` for the contract and next validation gates.
