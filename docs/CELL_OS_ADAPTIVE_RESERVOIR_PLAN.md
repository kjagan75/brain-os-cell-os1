# CELL-OS Software Adaptive Reservoir — Agile Research Plan

**Status:** R001, R001.1, R001.2 and R002 completed exact-head BRAIN-OS CI. R002's approved ten-seed comparison found evidence of harm from the tested Oja adaptation relative to the fixed reservoir; independent review is complete. Keep the R001.2 fixed reservoir as the current baseline.  
**Parent plan:** [BRAIN-OS Master Plan](BRAIN_OS_MASTER_PLAN.md).  
**Scope:** software-only experiments on an ordinary CPU. No physical devices, memristors, spin waves, quantum hardware, or specialist equipment.

## 1. Decision and relationship to BRAIN-OS

Adopt reservoir computing as a **candidate computational mechanism inside the original software CELL-OS concept**. Do not replace BRAIN-OS, create a second intelligence architecture, or restart the existing repository.

- **BRAIN-OS** remains the shared cognitive architecture: goals, knowledge, reasoning, planning, action, verification and learning.
- **CELL-OS** remains a network of computational cells, initially simulated in software.
- **Reservoir dynamics** provide a way to transform input sequences into rich, time-dependent network states. A readout learns to interpret those states.
- **Adaptive internal connections** are a later experimental variant, not an assumption. Conventional reservoir computing often keeps recurrent connections fixed and trains only the readout; adaptation must be tested against that baseline.
- **SQLite** remains the authoritative persistent knowledge store where integration is justified. Do not create a second general memory system for the reservoir.
- **Qwen/LLM use is not required** for the first experiments. Keep the experiment deterministic and CPU-first.

The MAID (Multiscale Adaptive Information Dynamics) framing remains a working research hypothesis, not an established theory or claim of scientific novelty. Software reservoir experiments can test computational properties; they cannot establish physical-computing advantages, AGI, consciousness or universal intelligence.

## 2. Preserve the original CELL-OS concept

Retain the original 100-cell allocation as a starting hypothesis, not an optimal design:

| Cell role | Initial count | Reservoir interpretation |
|---|---:|---|
| Compute | 40 | Nonlinear state transformations |
| Memory | 25 | Persistent knowledge interface and temporal-state support |
| Communication | 20 | Signal routing and recurrent coupling |
| Control | 10 | Input scaling, state regulation and run control |
| Reserve | 5 | Inactive capacity / later experiments |
| **Total** | **100** | |

For the first experiment, keep the 100-cell network simple and reproducible. The roles describe responsibilities, not five isolated subsystems. The recurrent reservoir may use the compute and communication capacity while the other roles support input, state capture and control. Avoid inventing complex cell APIs before the first result.

## 3. Research questions

1. Can a fixed 100-cell nonlinear recurrent network retain useful traces of sequential inputs?
2. Can a simple trained readout extract those traces for a measurable task?
3. Does the reservoir outperform simple baselines, not merely produce interesting-looking activation patterns?
4. Does changing internal connections improve generalisation, memory, robustness or cost over the fixed-reservoir baseline?
5. Can useful representations transfer to a second task without rebuilding the entire network?

## 4. Agile sequence

### R001 — Fixed software reservoir baseline (first increment)

**Goal:** one small, runnable, deterministic experiment that proves the end-to-end reservoir mechanism on the existing development machine.

**Build only:**
1. Inspect the existing CELL-OS/E001/E002 code and tests first. Reuse a suitable cell/state representation if it is genuinely simpler; otherwise create a small isolated experiment module. Do not rewrite existing code.
2. Instantiate 100 software cells with deterministic initial states and a reproducible sparse recurrent connection matrix.
3. Feed short, generated input sequences through a nonlinear state update. Record the reservoir state at each time step.
4. Train a small readout on a simple temporal task (for example, predict an earlier input bit after a delay). Use a deterministic train/test split and a fixed seed.
5. Compare against at least a simple persistence/majority baseline. Do not claim reservoir value if it does not beat the baseline.
6. Run from one documented command and print concise metrics. Save configuration, seed, metrics and summary as a small experiment artifact; do not persist every activation to the general knowledge store.
7. Add focused tests for determinism, dimensions, finite state values, input sensitivity, sequence order sensitivity and train/test separation.

**Keep it deliberately small:** one task, one fixed reservoir, one readout, one baseline, one command. No adaptive weights, Qwen, web access, agents, physical hardware, new database schema or held-out project data.

**R001 acceptance gates:**
- A fresh checkout can run the experiment with the repository's existing supported runtime and no new heavyweight dependency.
- The 100-cell topology and all experiment parameters are reproducible from the recorded configuration and seed.
- The readout is trained only on training sequences; reported test metrics use separate generated sequences.
- The result is compared to the declared baseline and includes per-delay performance or an equivalent temporal-memory measure.
- Repeated runs with the same configuration/seed produce identical results within the defined numerical tolerance.
- Failure to beat the baseline is a valid result: document it and diagnose; do not tune against the test set or weaken the gate.
- The existing BRAIN-OS test suite remains green.

**Definition of done:** one command runs the complete experiment, prints baseline-versus-reservoir results, writes a compact result artifact, and exits non-zero on invalid configuration or failed software invariants. Scientific performance acceptance is reported separately from CI.

### R002 — Adaptive-connection comparison

Only after R001 is reproducible, add one clearly specified local adaptation rule as a separate variant. Keep the fixed reservoir unchanged as the control. Compare both on identical train/test sequences and seeds.

Measure task score, temporal memory, stability, noise robustness, parameter drift, CPU time and memory. Add adaptation only if it produces a repeatable improvement on predeclared metrics without unacceptable stability or generalisation regressions. Preserve a no-adaptation fallback.

### R003 — Second task and reusable representations

Add one different temporal or sequence task. Test whether the same reservoir state features/readout approach can be reused or cheaply retrained. Distinguish shared representation reuse from simply training a new task-specific readout.

### R004 — Integrate into BRAIN-OS only if useful

Expose the best-performing reservoir as a bounded, registered capability/representation adapter. BRAIN-OS remains responsible for task goals, evidence, planning, evaluation and durable knowledge. Do not let raw reservoir activations become validated knowledge automatically.

### R005 — Later research, only when justified

Consider larger networks, alternative topologies, multiple timescales, online adaptation, continual learning and physical reservoirs only after a measured bottleneck or capability gap justifies them. Physical memristor, spin-wave, photonic, atomic or molecular devices are optional independent research directions, not dependencies of this software plan.

## 5. Measurement and scientific discipline

Record:
- task score and baseline score;
- performance by delay / temporal-memory horizon;
- train/test separation and random seed;
- robustness under controlled input noise;
- state stability (finite values, saturation and sensitivity);
- CPU time, peak memory and model/network size;
- configuration and code revision.

Predeclare the primary metric and comparison before evaluating. Use multiple seeds for a later confirmation run, but keep R001 small. Do not access E005.3 held-out data or reuse its seed ranges. No special experiment approval is implied by this plan; any protected benchmark, held-out data or seed allocation remains subject to the existing explicit approval rules.

A useful reservoir result is evidence of a particular computational advantage on a measured task. It is not evidence of general reasoning, semantic understanding, AGI, ASI, consciousness or UI.

## 6. First-step execution checklist

### R001.1 — fixed-protocol multi-seed confirmation

**Purpose:** test whether the initial R001 advantage persists across ten fresh deterministic seeds without changing the task or tuning against test data.

- Seeds: 43–52 inclusive; seed 42 remains the original R001 reference run.
- Fixed task: five-step delayed-bit recall.
- Fixed configuration: unchanged R001 defaults (100 cells, same topology-generation method, 24 training sequences, 12 test sequences, sequence length 180, washout 20, ridge 0.01 and all other R001 parameters).
- Per seed: report reservoir accuracy, persistence-baseline accuracy, their difference, and sample counts.
- Across seeds: report arithmetic means and sample standard deviations for both accuracies and the difference, plus the number of seeds beating baseline.
- Replication unit: seed-level result. Time steps within each generated sequence are correlated and are not independent replicates.
- No hyperparameter search, task changes, test-set tuning, E005.3 held-out data or protected seed ranges.

**Execution:** `npm --prefix r001 run confirm`. The output is `r001/results/r001.1-confirmation.json`; BRAIN-OS CI retains it as the `r001.1-confirmation` artifact.

**Acceptance interpretation:** a positive mean improvement is encouraging; consistency across seeds is reported rather than hidden behind a single aggregate. Do not start R002 solely because the mean is positive. Review the per-seed spread and failures first.

### Current implementation status — 2026-12-11

| Item | Evidence | Status |
|---|---|---|
| Existing CELL-OS/E001/E002 audit | E001 random-cell baseline; E002 sparse-neighbour network with Q-learning/Hebbian adaptation; neither is a clean fixed reservoir | Complete |
| R001 implementation | PR [#113](https://github.com/kjagan75/brain-os-cell-os1/pull/113), branch `experiment/r001-fixed-software-reservoir` | Implemented; exact-head CI passed |
| Runtime | Node.js 20+, dependency-free | Implemented |
| Experiment | Fixed 100-cell sparse recurrent network, nonlinear state update, ridge readout, delayed-bit recall, separate generated train/test sequences and persistence baseline | Implemented |
| Automated validation | Exact-head BRAIN-OS CI [#48733393387](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48733393387) passed on commit `6fda1a6f9463263fd60497cdabbe3182918c3a8d`; core regression, R001 tests, experiment and artifact upload succeeded | Passed |
| Scientific result | Seed 42; 5-step delayed-bit recall; 3,720 training samples and 1,860 test samples; reservoir accuracy 80.0538% vs persistence baseline 49.3011% (+30.7527 percentage points) | Initial positive result; confirmation pending |
| R001.1 multi-seed confirmation | [BRAIN-OS CI #48734659638](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48734659638); artifact `r001.1-confirmation`; seeds 43–52 | Passed: 10/10 seeds beat baseline; mean improvement +28.7204 pp |
| Independent review | [R001_INDEPENDENT_REVIEW.md](R001_INDEPENDENT_REVIEW.md); independently checked actual matrix eigenvalues for seeds 42–52 | Complete; scaling method needs correction/renaming |
| R001.2 controls and delay profile | [Independent review](R001_2_INDEPENDENT_REVIEW.md); [BRAIN-OS CI #48739851605](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48739851605); seeds 53–62; five delays; symmetric Jacobi-scaled reservoir vs stateless control | Passed exact-head CI; 10/10 paired wins at every delay |
| R002 adaptive reservoir | [Approved protocol](R002_ADAPTIVE_RESERVOIR_PROTOCOL.md), implementation `r001/r002.mjs`, artifact `r002-adaptive-vs-fixed`, seeds 63–72 | Exact-head CI passed; primary result is evidence of harm; independent review complete; candidate not promoted |

The measured result is limited to this synthetic task and one fixed seed. The 1,860 test samples come from 12 generated sequences and are temporally correlated; they are not 1,860 independent trials. This result is evidence of delayed-input information being recoverable from this reservoir on this setup, not evidence of general reasoning or intelligence.

The implementation is intentionally isolated: it does not change E001/E002, add another memory store, use Qwen/LLM, touch E005.3 held-out data or introduce physical hardware. The successful CI run establishes the tested software path and invariants; scientific generalisation still needs confirmation.

- [x] Inspect existing cell implementations, experiment conventions, package scripts and CI.
- [x] Identify the smallest safe location for the isolated R001 experiment.
- [x] Write the one-task delayed-bit input/output contract and persistence baseline metric.
- [x] Implement fixed 100-cell recurrent state updates and a ridge-regression readout.
- [x] Add deterministic tests for PRNG, repeatability, output bounds, invalid configuration, finite states, input/order sensitivity and disjoint train/test seed schedules.
- [x] Run R001 and the existing relevant tests through exact-head BRAIN-OS CI.
- [x] Record measured metrics, limitations, exact commit and CI result.
- [x] Complete R001.1 ten-seed confirmation and inspect per-seed variation.
- [x] Independently review the combined R001/R001.1 evidence.
- [x] Freeze and approve R001.2 control/delay protocol and fresh seed allocation 53–62 (user approval, 2026-12-11).
- [x] Complete R001.2 exact-head tests, ten-seed experiment, artifact inspection and independent technical review.
- [x] Draft R002 adaptive-vs-fixed protocol while preserving the R001.2 fixed control.
- [x] Obtain explicit user approval of the R002 Oja update (eta 0.001), train-only adaptation/rescaling, paired five-delay protocol and fresh seeds 63–72 (2026-12-11).
- [x] Implement R002 adaptive-vs-fixed experiment and deterministic invariants on the existing R001 branch.
- [x] Run exact-head BRAIN-OS CI, inspect the ten-seed artifact and independently review R002 results (CI #48755686107; review `R002_INDEPENDENT_REVIEW.md`).

**Agile rule:** deliver R001 as one small end-to-end increment. Do not split it into a long sequence of architecture-only steps. Do not proceed to R003 or BRAIN-OS integration until R002 has a reproducible result and independent review.


### R001.2 — paired recurrent control and temporal-memory profile (approved; completed)

**Approval:** user explicitly approved this frozen protocol and fresh seed range 53–62 on 2026-12-11. Historical R001/R001.1 code and results remain unchanged.

**Frozen protocol:**
- Seeds: 53–62 inclusive, exactly ten seed-level replications.
- Network: 100 software cells; symmetric sparse recurrent matrix (connection probability 0.1); same deterministic input projection for both arms.
- Recurrent arm: nonlinear leaky state update using the symmetric recurrent matrix. Compute the matrix eigenvalues with cyclic Jacobi rotations and scale the maximum absolute eigenvalue to 0.9; verify the measured value.
- Control arm: same 100 cells and exact same input projection, with recurrent weights disabled and no state carry-over (stateless input-only control). This avoids leaving the leak term as an unacknowledged temporal-memory path.
- Delays: 1, 2, 5, 10 and 20 steps.
- Data: for each seed, identical generated training and test sequences across both arms; training/test seed schedules are disjoint. Use a common time window for every delay, beginning at washout + maxDelay = 40, giving 140 usable steps per sequence.
- Samples: 3,360 training and 1,680 test samples per delay, per seed, per arm.
- Readout: ridge regression, lambda 0.01, separately trained per arm and delay on training sequences only. No hyperparameter search or test-set tuning.
- Baseline: retain persistence (predict current bit) for continuity.
- Report per seed and delay: both arm accuracies, persistence accuracy, paired recurrent-minus-control difference, train/test counts, state stability and elapsed execution time. Report means and sample standard deviations across seeds.
- Replication unit: seed. Time steps within sequences are correlated and are not independent replications.

**Scientific decision rule:** CI success establishes implementation and reproducibility only. The scientific question is whether recurrence improves delayed-bit recall over the stateless paired control, especially at the predeclared five-step delay, and how the paired advantage changes across the delay profile. A null or negative result is valid; do not tune against test data. R002 adaptive connections remain blocked until the results and independent review justify proceeding.

No Qwen/LLM, adaptation, database changes, E005.3 held-out data, physical hardware or BRAIN-OS integration is included.
 
### R001.2 — execution result and decision

Exact-head BRAIN-OS CI [#48739851605](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48739851605) passed on commit `76b37eefdc31d6fc9209848df0c0f5b84976c922`, including the shared-core regression suite, R001/R001.1 tests and experiments, strengthened R001.2 determinism/seed-allocation tests, the ten-seed R001.2 experiment and artifact upload.

| Delay | Recurrent mean | Stateless control mean | Persistence mean | Paired recurrent advantage | Seeds beating control |
|---:|---:|---:|---:|---:|---:|
| 1 | 100.00% | 50.39% | 50.07% | +49.61 pp | 10/10 |
| 2 | 96.43% | 50.20% | 49.69% | +46.23 pp | 10/10 |
| 5 | 73.33% | 50.39% | 49.87% | +22.94 pp | 10/10 |
| 10 | 65.58% | 50.06% | 49.81% | +15.52 pp | 10/10 |
| 20 | 59.91% | 50.64% | 50.06% | +9.27 pp | 10/10 |

All seeds measured spectral radius 0.9. No activation reached the saturation threshold. Mean CI-runner execution was approximately 168 ms for the recurrent arm and 81 ms for the stateless control. These timings are machine-specific.

**Decision:** the R001.2 scientific gate passed for this task: recurrence improves five-step delayed-bit recall versus the stateless paired control, and the advantage remains positive through delay 20. This supports designing R002 as a separate adaptive-versus-fixed comparison; it does not justify general BRAIN-OS integration or claims of general intelligence. R002 must preserve the fixed reservoir as control and use a new predeclared protocol and fresh seeds explicitly approved before execution.

Independent review: [docs/R001_2_INDEPENDENT_REVIEW.md](R001_2_INDEPENDENT_REVIEW.md). Artifact: `r001.2-control-profile`. No E005.3 held-out data was accessed.

### R002 — adaptive versus fixed reservoir (approved; completed; candidate rejected)

The frozen and user-approved protocol is documented in [R002_ADAPTIVE_RESERVOIR_PROTOCOL.md](R002_ADAPTIVE_RESERVOIR_PROTOCOL.md). It compared the unchanged R001.2 fixed reservoir with an identically initialized copy adapted by the symmetric local Oja-style update (eta 0.001) during training inputs only. The adapted matrix was rescaled once to spectral radius 0.9 and frozen before readout replay and test evaluation. Ten fresh paired seeds 63–72 were used; delay 5 was the predeclared primary endpoint.

Exact-head BRAIN-OS CI [#48755686107](https://github.com/kjagan75/brain-os-cell-os1/actions/runs/48755686107) passed on `a8875c348cd357bcd76ade0e1ead138db56b5c86`, including shared-core regression, R001/R001.1/R001.2 validation, R002 tests, the ten-seed experiment and artifact upload. Artifact: `r002-adaptive-vs-fixed`.

| Delay | Fixed mean | Adaptive mean | Adaptive − fixed | Seeds adaptive beats fixed |
|---:|---:|---:|---:|---:|
| 1 | 100.00% | 100.00% | 0.00 pp | 0/10 |
| 2 | 98.16% | 80.11% | −18.05 pp | 0/10 |
| 5 (primary) | 73.05% | 70.29% | **−2.76 pp** | **0/10** |
| 10 | 65.23% | 62.89% | −2.34 pp | 0/10 |
| 20 | 60.63% | 59.01% | −1.62 pp | 1/10 |

At delay 5, mean paired difference was −2.7619 pp, seed-level SD 0.6344 pp, and the independently recalculated two-sided 95% Student-t interval was [−3.2158, −2.3081] pp. All ten seed-level differences were negative.

Adaptation diagnostics: mean pre-rescaling spectral radius 9.8839, mean rescaling factor 0.09136, and mean adaptation-state saturation fraction 45.69% (range 31.65%–56.87%). The final matrices preserved symmetry and sparsity, measured spectral radius 0.9, and produced finite, non-saturated frozen replay states.

**Decision:** the exact Oja rule/rate/schedule/rescaling combination shows evidence of harm on this synthetic task and is not promoted. This does not disprove all adaptive-reservoir approaches. Do not tune or rerun under the same R002 label. Independent review: [R002_INDEPENDENT_REVIEW.md](R002_INDEPENDENT_REVIEW.md).
