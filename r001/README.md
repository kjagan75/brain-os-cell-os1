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
