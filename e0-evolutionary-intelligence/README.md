# BRAIN-OS E0 — Evolutionary Intelligence Foundation

An independent-from-scratch Python research prototype. This project lives in its own directory and branch; it does not import, call, or reuse existing BRAIN-OS/NLCI implementation code.

## Initial scope
Demonstrate the smallest evidence-driven loop:
1. represent internal needs and capabilities;
2. derive bounded intrinsic drives from unmet needs and uncertainty;
3. create a goal from an observed knowledge gap;
4. act in a tiny deterministic environment;
5. store experience in SQLite with provenance;
6. evaluate the outcome and update internal state.

This is a research prototype, not an AGI claim.

## Requirements
- Python 3.12+
- No third-party runtime dependencies in the initial kernel
- SQLite (Python standard library)
- pytest for development tests

## Run
```bash
python -m pip install -e ".[dev]"
python -m e0_foundation
pytest
```

The default demo uses a synthetic environment and does not require an LLM, network access, credentials, or a dataset.

## Evidence policy
A feature is considered implemented only when:
- its behaviour is specified;
- tests cover normal and failure cases;
- the full suite passes;
- the demo emits inspectable evidence;
- claims remain within what the tests demonstrate.

## Safety boundary
The prototype may propose learning goals and candidate strategy changes. It cannot alter its protected objective, execute arbitrary shell commands, access external accounts, spend money, or deploy self-modifying code. Candidate changes require tests and explicit promotion gates.
