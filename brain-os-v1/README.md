# BRAIN-OS V1 — Intelligence Model

This directory is the clean, independent V1 solution. It does not import or modify the previous BRAIN-OS runtime, E-series experiments, CELL-OS experiments, or Qwen-backed language work.

## Start here

1. Read [the intelligence model](docs/INTELLIGENCE_MODEL.md).
2. Read [the implementation plan](docs/IMPLEMENTATION_PLAN.md).
3. Run the initial local learning slice.

## Requirements

- Node.js 22.13 or later
- No external npm dependencies
- CPU-only
- SQLite through Node's built-in node:sqlite module

## Run

From this directory:

    node src/demo.mjs

Run tests:

    npm test

The demo creates brain-os-v1.sqlite in the current directory. Pass a different database path as the first argument:

    node src/demo.mjs ./data/brain.sqlite

## What the first code slice does

- Accepts numerical observations without semantic labels.
- Learns prototype clusters incrementally.
- Assigns internal concept IDs without names such as dog, car, or person.
- Learns transition frequencies between discovered concepts.
- Predicts the next concept when a transition has enough evidence.
- Records prediction outcomes.
- Persists concepts, experiences, transitions, and prediction events in SQLite.

This is a deliberately small, inspectable research baseline. It is not yet a general intelligence system. Its input is already a numerical feature vector, so the upstream perception/encoding problem remains open. Prototype discovery is not equivalent to semantic understanding.

## Separation rule

All prior repository material remains available as legacy/reference work in the existing paths and Git history. V1 is developed only under this directory until it has independently passed its acceptance gates. CELL-OS is not part of this implementation.
