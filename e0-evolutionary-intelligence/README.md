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
- A metacognitive monitor that scores predicted binary success against observed outcomes using Brier score, aggregate calibration gap, a Beta(1,1) posterior mean, and a Wilson interval.

The calibration monitor is currently a standalone measurement primitive; it is not yet connected to goal selection or strategy adaptation. This remains a small closed-world demonstration, not open-ended curiosity, general reasoning, or an AGI claim. The environment exposes a finite list of concepts and is the source of answers.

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
