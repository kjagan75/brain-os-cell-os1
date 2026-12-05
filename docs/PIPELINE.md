# Experiment evidence pipeline

## What it automates

- Waits for the existing **Node.js experiments** workflow to finish successfully on `main`.
- Checks out the exact commit tested by that workflow.
- Re-runs the active experiment's tests.
- Runs the paired benchmark with 25 seeds in stationary, context-shift and high-noise environments.
- Validates the expected 3 × 5 × 25 result structure and finite metrics.
- Produces raw JSON, a human-readable report and a source checkpoint.
- Uploads the evidence as a GitHub Actions artifact retained for 90 days.

It can also be started manually from the Actions tab using **Experiment evidence pipeline → Run workflow**.

## What it deliberately does not automate

It does not generate or commit code fixes, change scientific acceptance thresholds, start an unreviewed new experiment, merge pull requests or deploy software. A failed gate produces a failed run and retained GitHub logs; diagnosis and code changes must be reviewed. This avoids an unbounded self-modifying loop.

## Current stage

The pipeline currently validates E002.18 only. The roadmap stages E003–E008 must be added to the gate after their specifications, tests and acceptance criteria exist. E003 is not auto-started by this workflow.
