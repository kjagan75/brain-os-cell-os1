# BRAIN-OS / CELL-OS — Continuity Handover

Last maintained: 2026-12-05

## Purpose
This file is the restart point for a new ChatGPT conversation or a human reviewer. Read it before taking action. The GitHub repository is the source of truth for code, workflow history and evidence.

## Active experiment
- **Current stage:** E002.18 — Selective Experiment Acquisition.
- **Repository:** https://github.com/kjagan75/brain-os-cell-os1
- **Branch:** main.
- **Latest known source fix:** `ea0f4f40852b69df67d8eebb08ad88d06255b720` — fixed fixed-exploration policy fallback.
- **Scientific status:** NOT YET ACCEPTED. A green test run is not sufficient. Inspect the complete benchmark artifact and compare all five policies across all three environments before marking E002.18 complete.
- **Next stage:** E003 — Independent Learning. NOT STARTED and must not be started without explicit user approval after E002.18 acceptance review.

## E002.18 benchmark design
- 100 independent cells; 360 decision epochs.
- Five policies: random, fixed exploration, UCB, selective acquisition, selective acquisition without opportunity cost.
- Three environments: stationary, context shift, high noise.
- 25 paired seeds per policy/environment.
- Review mean reward, mean regret, acquisition rate and paired reward delta versus UCB.
- Check reproducibility, expected comparisons, anomalies and whether selective acquisition actually improves outcomes. Do not assume it wins.

## Automation and monitoring
- `.github/workflows/experiment-pipeline.yml`: runs the E002.18 tests and benchmark after the matching source workflow succeeds; validates the 3 × 5 × 25 evidence structure and uploads a 90-day artifact.
- `.github/workflows/hourly-experiment-monitor.yml`: read-only hourly GitHub Actions monitor. It reports the latest source-test and evidence-pipeline status and a recommended next action in the GitHub Actions Job Summary. It does not edit code, commit, rerun jobs, change thresholds or start E003.
- `docs/PIPELINE.md`: operating guide.
- `docs/EXPERIMENT_ROADMAP.md`: E003–E008 roadmap and acceptance criteria.
- A separate ChatGPT morning briefing is scheduled for 8:00 AM Europe/Dublin; it reviews GitHub status and E002.18 evidence. ChatGPT scheduled tasks do not run hourly and cannot be relied on to create a replacement conversation automatically.

## Rules for continuing
1. Fetch the latest `main` branch files and GitHub Actions runs; do not rely on stale run IDs or assumptions in this handover.
2. Identify the latest source-test run and matching evidence-pipeline run by commit SHA.
3. If running, report what is still in progress; do not launch duplicate runs.
4. If failed, inspect the failed job logs and propose the smallest safe correction with exact file/step details.
5. Do not make source-code edits, commits, reruns, threshold changes or E003 progression without explicit user approval.
6. Stop after three unsuccessful repair attempts or whenever a scientific/design decision is needed.
7. Keep prior experiment evidence immutable. Preserve commit SHA, configuration, seeds, raw benchmark and report.
8. Do not claim completion from green CI alone. Scientific acceptance requires review of measured results against the pre-registered criteria.

## Next action
Check the newest GitHub Actions runs on `main`. If the matching E002.18 evidence pipeline is complete, inspect its artifact and provide a concise scientific acceptance assessment. Otherwise report the precise blocker and next safe action. Do not start E003.
