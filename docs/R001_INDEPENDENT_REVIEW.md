# R001 / R001.1 — Independent technical review

**Reviewed revision:** `df75551af7695bef09c3e340c3aefd3ac9c7f1bb`  
**CI:** [BRAIN-OS CI #48734659638](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48734659638) — completed successfully.  
**Scope:** code, fixed-protocol confirmation artifact, and interpretation. No E005.3 held-out data accessed.

## 1. Confirmed evidence

R001.1 completed the predeclared ten seeds (43–52), with the unchanged 100-cell, five-step delayed-bit configuration.

| Metric | Result |
|---|---:|
| Mean reservoir accuracy | 78.7849% |
| Seed-level SD, reservoir accuracy | 1.0726 percentage points |
| Mean persistence baseline | 50.0645% |
| Seed-level SD, baseline | 1.3941 percentage points |
| Mean improvement | +28.7204 percentage points |
| Seed-level SD, improvement | 1.9962 percentage points |
| Seeds beating baseline | 10 / 10 |

Each seed used 3,720 training samples and 1,860 test samples. The seed is the replication unit; time steps within each test sequence are correlated. This is repeatable evidence for one synthetic task, not evidence of general reasoning or intelligence.

## 2. Review findings

### Finding A — spectral-radius scaling is not a reliable spectral-radius calculation

The current implementation performs 60 real-vector power iterations, then treats the final vector norm as the dominant eigenvalue magnitude. For a general non-symmetric recurrent matrix, this norm is not guaranteed to equal the spectral radius; complex dominant eigenvalues and non-normality can make the estimate inaccurate.

An independent eigenvalue calculation on the generated matrices for seeds 42–52 found actual post-scaling spectral radii ranging approximately from 0.763 to 0.964, rather than a consistent 0.9. This does not invalidate the measured task scores, but it means the configuration label `spectralRadius: 0.9` overstates what the implementation currently guarantees.

**Disposition:** retain the historical R001/R001.1 result unchanged. In the next experiment version, either implement and test a defensible spectral-radius estimator or use an explicitly named, mathematically bounded scaling rule and report the resulting measured value. Do not silently rewrite the historical experiment.

### Finding B — persistence is a weak control

The current baseline predicts the current input bit for a target five time steps in the past. For independent random bits this is expected to be near chance. The 28.72-point improvement is real against that baseline, but the comparison alone does not isolate the value of recurrent state from other possible effects.

**Disposition:** add a recurrence-disabled control with the same input projection, feature dimension, training sequences, readout method and test sequences. Keep the existing persistence baseline for continuity. Predeclare the control before running it.

### Finding C — one delay does not characterize temporal memory

The experiment only evaluates a five-step delay. It does not show how memory changes across short and longer horizons.

**Disposition:** report a predeclared delay profile (for example 1, 2, 5, 10 and 20 steps) for the fixed recurrent reservoir and recurrence-disabled control. Train each readout on training sequences only and evaluate on the same held-out sequence set. No test-set tuning.

### Finding D — scope and software validation

The experiment is dependency-free, deterministic, isolated from E001/E002, and passed the shared BRAIN-OS CI job. The result artifact and confirmation artifact were uploaded. No adaptation, Qwen/LLM, database changes, physical hardware or held-out project data were used.

The current validation supports the software execution path and this task-specific result. It does not yet justify R002 adaptive connections or BRAIN-OS integration.

## 3. Decision

- **R001:** implementation and exact-head CI passed.
- **R001.1:** ten-seed confirmation passed; all ten seeds beat the persistence baseline.
- **R001/R001.1 scientific interpretation:** positive and repeatable on the declared synthetic task, with the limitations above.
- **R002 adaptive connections:** hold.
- **Next increment:** R001.2 — control and temporal-memory profile, including correction or precise renaming of the recurrent-matrix scaling method.

R001.2 must have a frozen protocol, explicit seed allocation, paired comparison design, and independent result review before any adaptation work begins.
