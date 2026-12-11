# EHN-2 A→B→A Association Retention Results

Date: 2026-12-11  
Execution: [BRAIN-OS Core and Experiment Validation run #436](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48901789194)  
Status: 60 matched runs completed; full combined workflow passed.

## Method

- 20 deterministic seeds; 3,000 steps per phase.
- Sequence: A → B → A-return.
- During each phase, the active source is paired with the target at a one-step delay; the other source is independent at 5% per step.
- Both synapses persist across phases. No reset or replay occurs.
- Static control, unchanged EHN-1 baseline and balanced-neutral candidate use matched event schedules.

## Results

| Variant | Phase | Mean A weight | Mean B weight | Mean relevant margin | Minimum margin | Positive-margin rate |
|---|---|---:|---:|---:|---:|---:|
| Static | A | 0.1000 | 0.1000 | 0.0000 | 0.0000 | 0.0% |
| Static | B | 0.1000 | 0.1000 | 0.0000 | 0.0000 | 0.0% |
| Static | A-return | 0.1000 | 0.1000 | 0.0000 | 0.0000 | 0.0% |
| EHN-1 baseline | A | 2.0000 | 1.7032 | 0.2968 | 0.0000 | 85.0% |
| EHN-1 baseline | B | 1.9669 | 2.0000 | 0.0331 | 0.0000 | 95.0% |
| EHN-1 baseline | A-return | 2.0000 | 1.9567 | 0.0433 | 0.0000 | 90.0% |
| Balanced-neutral candidate | A | 2.0000 | 0.1989 | 1.8011 | 1.5224 | 100.0% |
| Balanced-neutral candidate | B | 1.7997 | 2.0000 | 0.2003 | 0.0083 | 100.0% |
| Balanced-neutral candidate | A-return | 2.0000 | 1.8001 | 0.1999 | 0.0361 | 100.0% |

## Candidate retention summary

- Mean A retention fraction after learning B: **0.8998** (about 90%).
- Mean B acquisition during phase B: **1.8011**.
- Mean A recovery from B phase to A-return: **0.2003**.
- Candidate positive-margin rate: 100% in all three phases across 20 seeds.
- EHN-1 baseline positive-margin rates were 85%, 95% and 90% respectively.

## Interpretation

The candidate learned B while retaining most of A, then strengthened A again when the task returned to A. It outperformed the unchanged EHN-1 baseline on relevant-versus-distractor margin in all three phases.

This is evidence for one controlled two-association retention task, not broad continual learning or general intelligence. The minimum candidate margin during B was 0.0083, so the weakest seed had only a small separation; this should remain visible in future validation.

## Decision

The balanced-neutral rule has passed the current mathematical, synthetic distribution, relevant-versus-distractor, SQLite restart, resource-probe and A→B→A retention gates. Keep it as an **optional EHN-2 experimental synapse rule**. Do not replace or modify EHN-1, and do not claim general continual learning. Next validate it in a small EHN-2 network-level end-to-end task with persistence and resource measurements.
