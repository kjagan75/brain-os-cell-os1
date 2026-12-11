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

## R001.2 — paired recurrent control and temporal-memory profile

Run the predeclared paired experiment:

```sh
npm --prefix r001 run r001.2
npm --prefix r001 test
```

R001.2 uses fresh seeds 53–62 and delays 1, 2, 5, 10 and 20. Each seed creates one symmetric 100-cell recurrent matrix and one input projection. The recurrent arm uses the matrix; the control arm uses the exact same input projection and cell count with recurrent weights disabled and no state carry-over (stateless input-only control). This avoids leaving the leaky self-state as a hidden memory path. Both arms use identical generated train/test sequences, a common set of usable time steps, and a fixed ridge readout (lambda 0.01) trained separately for each delay. The persistence baseline is retained.

The symmetric matrix is scaled with a Jacobi eigenvalue calculation so its measured spectral radius is 0.9. The artifact reports per-seed paired accuracy, seed-level means and sample standard deviations, activation stability, and execution time. It writes `r001/results/r001.2-control-profile.json`.

This is a synthetic temporal-memory control experiment, not a general intelligence test. No adaptation, Qwen/LLM, database changes, E005.3 held-out data or physical hardware are involved.
