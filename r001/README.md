# R001 — Fixed software reservoir baseline

CPU-only, dependency-free Node.js 20+ experiment. It creates a deterministic 100-cell sparse recurrent network, trains a ridge-regression readout on generated training sequences, and evaluates delayed-bit recall on independent generated test sequences.

## Run

From the repository root:

```sh
npm --prefix r001 run experiment
npm --prefix r001 test
```

The experiment writes `r001/results/r001-result.json` (or use a custom output path as the first CLI argument). The baseline predicts the current input bit; the reservoir predicts the bit from five time steps earlier. All results are synthetic and task-specific.

No existing E001/E002 code is modified. No adaptation, LLM, external data, or database is used.

## R001.1 — multi-seed confirmation

Run the predeclared ten-seed confirmation:

```sh
npm --prefix r001 run confirm
```

This runs the unchanged R001 configuration on seeds 43–52 (seed 42 remains the original baseline run), reports each seed separately, and summarizes the per-seed mean and sample standard deviation for reservoir accuracy, persistence-baseline accuracy and their difference. The summary counts how many seeds beat baseline. It writes `r001/results/r001.1-confirmation.json`.

Seeds, task, delay, model size, training/test sequence counts and hyperparameters are fixed. No parameter tuning is performed against the test sequences. Treat the ten seeds as replication units; time steps within a sequence are correlated.
